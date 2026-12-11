import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/core/client';
import { CorePrismaService } from '../prisma/core-prisma.service';

interface TokenRecord {
  tokenHash: string;
  expiresAt: Date;
  ip: string;
  userAgent?: string;
}

type Rotation = { kind: 'invalid' } | { kind: 'reuse' } | { kind: 'rotated' };

/** Persiste los hashes de renovación y serializa los cambios por usuario. */
@Injectable()
export class RefreshTokenRepository {
  constructor(private readonly prisma: CorePrismaService) {}

  /** Devuelve el registro del token por su hash, si existe. */
  findByHash(tokenHash: string) {
    return this.prisma.refreshToken.findUnique({ where: { tokenHash } });
  }

  /** Abre una familia de renovación para un usuario. */
  async create(userId: string, sessionId: string, token: TokenRecord): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId);
      await tx.refreshToken.create({ data: { ...token, userId, sessionId } });
    });
  }

  /** Rota el token en una transacción o revoca todas las familias si ya estaba revocado. */
  rotate(userId: string, previousId: string, replacement: TokenRecord | null): Promise<Rotation> {
    return this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId);
      const previous = await tx.refreshToken.findUnique({ where: { id: previousId, userId } });
      if (!previous) return { kind: 'invalid' };

      const now = new Date();
      if (previous.revokedAt) {
        await tx.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { kind: 'reuse' };
      }
      if (!replacement || previous.expiresAt <= now) return { kind: 'invalid' };

      const next = await tx.refreshToken.create({
        data: { ...replacement, userId, sessionId: previous.sessionId },
      });
      await tx.refreshToken.update({
        where: { id: previousId },
        data: { revokedAt: now, replacedById: next.id },
      });
      return { kind: 'rotated' };
    });
  }

  /** Revoca los tokens activos de una familia del usuario. */
  async revokeSession(userId: string, sessionId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId);
      await tx.refreshToken.updateMany({
        where: { userId, sessionId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }

  /** Comprueba si la familia todavía tiene un token de renovación vigente. */
  async isSessionActive(userId: string, sessionId: string): Promise<boolean> {
    const active = await this.prisma.refreshToken.findFirst({
      where: { userId, sessionId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true },
    });
    return active !== null;
  }

  private async lockUser(tx: Prisma.TransactionClient, userId: string): Promise<void> {
    // La misma fila coordina login, rotación y revocación, incluso entre instancias de la API.
    await tx.$queryRaw`SELECT id FROM public.users WHERE id = ${userId}::uuid FOR UPDATE`;
  }
}
