import { Injectable } from '@nestjs/common';
import type { OneTimeTokenPurpose } from '../../generated/core/client';
import { CorePrismaService } from '../prisma/core-prisma.service';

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
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.oneTimeToken.updateMany({
        where: { userId, purpose, usedAt: null },
        data: { usedAt: now },
      }),
      this.prisma.oneTimeToken.create({ data: { userId, purpose, tokenHash, expiresAt } }),
    ]);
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
