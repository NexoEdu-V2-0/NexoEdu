import { Injectable } from '@nestjs/common';
import { Prisma, type OneTimeTokenPurpose, type UserStatus } from '../../generated/core/client';
import { CorePrismaService } from '../prisma/core-prisma.service';
import { lockAuthUser } from './auth-lock';

/** Acceso a `public.one_time_tokens`. Solo guarda y consulta hashes, nunca el token. */
@Injectable()
export class OneTimeTokenRepository {
  constructor(private readonly prisma: CorePrismaService) {}

  /**
   * Cierra los tokens vigentes del mismo propósito y guarda el nuevo, todo en
   * una transacción: así nunca quedan dos enlaces de activación válidos.
   * @returns Si se guardó el token con el estado de cuenta solicitado.
   */
  async replace(
    userId: string,
    purpose: OneTimeTokenPurpose,
    tokenHash: string,
    expiresAt: Date,
    requiredStatus?: UserStatus,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await lockAuthUser(tx, userId);
      if (requiredStatus) {
        const account = await tx.user.findUnique({
          where: { id: userId },
          select: { status: true },
        });
        if (account?.status !== requiredStatus) return false;
      }
      await tx.oneTimeToken.updateMany({
        where: { userId, purpose, usedAt: null },
        data: { usedAt: new Date() },
      });
      await tx.oneTimeToken.create({ data: { userId, purpose, tokenHash, expiresAt } });
      return true;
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
   * Actualiza la cuenta pendiente y su token vigente en una sola transacción.
   * @returns Si se actualizaron ambos registros.
   * @throws Si la base falla por una causa diferente a que falte una fila elegible.
   */
  async activateAccount(userId: string, tokenHash: string, passwordHash: string): Promise<boolean> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await lockAuthUser(tx, userId);
        const now = new Date();
        // Si el update anidado no encuentra el token, Prisma revierte también el cambio de cuenta.
        await tx.user.update({
          where: {
            id: userId,
            status: 'PENDING_ACTIVATION',
            memberships: { some: { status: 'ACTIVE', tenant: { status: 'ACTIVE' } } },
          },
          data: {
            passwordHash,
            status: 'ACTIVE',
            passwordChangedAt: now,
            oneTimeTokens: {
              update: { where: this.activationFilter(tokenHash), data: { usedAt: now } },
            },
          },
          select: { id: true },
        });
      });
      return true;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        return false;
      }
      throw error;
    }
  }

  private activationFilter(tokenHash: string) {
    return {
      tokenHash,
      purpose: 'ACTIVATION' as const,
      usedAt: null,
      expiresAt: { gt: new Date() },
    };
  }

  /** Marca como usados los tokens vigentes de un usuario y propósito. */
  async closeAll(userId: string, purpose: OneTimeTokenPurpose): Promise<void> {
    await this.prisma.oneTimeToken.updateMany({
      where: { userId, purpose, usedAt: null },
      data: { usedAt: new Date() },
    });
  }

  /** Cierra solo el enlace emitido, aunque otra petición ya haya generado uno nuevo. */
  async closeByHash(tokenHash: string): Promise<void> {
    await this.prisma.oneTimeToken.updateMany({
      where: { tokenHash, usedAt: null },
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
