import { Injectable } from '@nestjs/common';
import type { OneTimeTokenPurpose, Prisma } from '../../generated/core/client';
import { CorePrismaService } from '../prisma/core-prisma.service';
import { invalidActivationLink } from './activation-errors';

/** Acceso a `public.one_time_tokens`. Solo guarda y consulta hashes, nunca el token. */
@Injectable()
export class OneTimeTokenRepository {
  constructor(private readonly prisma: CorePrismaService) {}

  /**
   * Cierra los tokens vigentes del mismo propósito y guarda el nuevo, todo en
   * una transacción: así nunca quedan dos enlaces de activación válidos.
   */
  async replace(
    userId: string,
    purpose: OneTimeTokenPurpose,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId);
      if (purpose === 'ACTIVATION') {
        const account = await tx.user.findUnique({
          where: { id: userId },
          select: { status: true },
        });
        if (account?.status !== 'PENDING_ACTIVATION') throw invalidActivationLink();
      }
      await tx.oneTimeToken.updateMany({
        where: { userId, purpose, usedAt: null },
        data: { usedAt: new Date() },
      });
      await tx.oneTimeToken.create({ data: { userId, purpose, tokenHash, expiresAt } });
    });
  }

  /** Busca el titular de un enlace de activación vigente sin modificarlo. */
  findActivationAccount(tokenHash: string) {
    return this.prisma.oneTimeToken.findFirst({
      where: {
        ...this.activationFilter(tokenHash),
        user: { status: 'PENDING_ACTIVATION' },
      },
      select: { user: { select: { id: true, email: true } } },
    });
  }

  /**
   * Activa la cuenta y consume el enlace en una sola transacción.
   * @throws Si el enlace se invalidó o la cuenta dejó de poder activarse.
   */
  async activateAccount(userId: string, tokenHash: string, passwordHash: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId);
      const token = await tx.oneTimeToken.updateMany({
        where: { ...this.activationFilter(tokenHash), userId },
        data: { usedAt: new Date() },
      });
      if (token.count !== 1) throw invalidActivationLink();

      const account = await tx.user.updateMany({
        where: {
          id: userId,
          status: 'PENDING_ACTIVATION',
          memberships: { some: { status: 'ACTIVE', tenant: { status: 'ACTIVE' } } },
        },
        data: { passwordHash, status: 'ACTIVE', passwordChangedAt: new Date() },
      });
      if (account.count !== 1) throw invalidActivationLink();
    });
  }

  private activationFilter(tokenHash: string) {
    return {
      tokenHash,
      purpose: 'ACTIVATION' as const,
      usedAt: null,
      expiresAt: { gt: new Date() },
    };
  }

  private async lockUser(tx: Prisma.TransactionClient, userId: string): Promise<void> {
    // El reenvío y la activación se ordenan por cuenta para que el enlace reemplazado no se use.
    await tx.$queryRaw`SELECT id FROM public.users WHERE id = ${userId}::uuid FOR UPDATE`;
  }

  /** Marca como usados los tokens vigentes de un usuario y propósito. */
  async closeAll(userId: string, purpose: OneTimeTokenPurpose): Promise<void> {
    await this.prisma.oneTimeToken.updateMany({
      where: { userId, purpose, usedAt: null },
      data: { usedAt: new Date() },
    });
  }

  /** Indica si el usuario tiene un token sin usar y sin vencer para ese propósito. */
  async hasValid(userId: string, purpose: OneTimeTokenPurpose, now: Date): Promise<boolean> {
    const count = await this.prisma.oneTimeToken.count({
      where: { userId, purpose, usedAt: null, expiresAt: { gt: now } },
    });
    return count > 0;
  }

  /**
   * Marca el token como usado solo si sigue vigente y devuelve su usuario.
   * Es un único UPDATE condicionado, así dos clics al mismo enlace no lo usan dos veces.
   * @returns el id del usuario, o null si el token no existe, ya se usó o venció.
   */
  async markUsed(
    tokenHash: string,
    purpose: OneTimeTokenPurpose,
    now: Date,
  ): Promise<string | null> {
    const updated = await this.prisma.oneTimeToken.updateManyAndReturn({
      where: { tokenHash, purpose, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
      select: { userId: true },
    });
    return updated[0]?.userId ?? null;
  }
}
