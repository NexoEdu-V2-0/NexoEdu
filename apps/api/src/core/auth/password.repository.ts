import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/core/client';
import { CorePrismaService } from '../prisma/core-prisma.service';
import { lockAuthUser } from './auth-lock';

type AuditChange = (tx: Prisma.TransactionClient) => Promise<void>;

/** Guarda la contraseña, invalida las credenciales anteriores y registra el cambio en Core. */
@Injectable()
export class PasswordRepository {
  constructor(private readonly prisma: CorePrismaService) {}

  /** Busca una cuenta activa con un enlace de restablecimiento utilizable. */
  findResetAccount(tokenHash: string) {
    return this.prisma.oneTimeToken.findFirst({
      where: {
        tokenHash,
        purpose: 'PASSWORD_RESET',
        expiresAt: { gt: new Date() },
        usedAt: null,
        user: { status: 'ACTIVE' },
      },
      select: { userId: true },
    });
  }

  /** Consume el enlace una sola vez y revoca todas las sesiones de la cuenta. */
  reset(
    userId: string,
    tokenHash: string,
    passwordHash: string,
    audit: AuditChange,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await lockAuthUser(tx, userId);
      const now = new Date();
      const confirmed = await tx.oneTimeToken.updateMany({
        where: {
          userId,
          tokenHash,
          purpose: 'PASSWORD_RESET',
          expiresAt: { gt: now },
          usedAt: null,
          user: { status: 'ACTIVE' },
        },
        data: { usedAt: now },
      });
      if (confirmed.count !== 1) return false;
      await savePassword(tx, userId, passwordHash, now);
      await audit(tx);
      return true;
    });
  }

  /** Cambia la contraseña solo si la sesión y el hash verificados siguen vigentes. */
  change(
    userId: string,
    sessionId: string,
    previousHash: string,
    passwordHash: string,
    audit: AuditChange,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await lockAuthUser(tx, userId);
      const now = new Date();
      const user = await tx.user.findFirst({
        where: {
          id: userId,
          status: 'ACTIVE',
          refreshTokens: {
            some: { sessionId, revokedAt: null, expiresAt: { gt: now } },
          },
        },
        select: { passwordHash: true },
      });
      if (!user) return 'invalid-session';
      if (user.passwordHash !== previousHash) return 'password-changed';
      await savePassword(tx, userId, passwordHash, now, sessionId);
      await audit(tx);
      return 'success';
    });
  }
}

async function savePassword(
  tx: Prisma.TransactionClient,
  userId: string,
  passwordHash: string,
  now: Date,
  keepSessionId?: string,
) {
  await tx.user.update({ where: { id: userId }, data: { passwordHash, passwordChangedAt: now } });
  await tx.oneTimeToken.updateMany({
    where: { userId, purpose: 'PASSWORD_RESET', usedAt: null },
    data: { usedAt: now },
  });
  await tx.refreshToken.updateMany({
    where: {
      userId,
      revokedAt: null,
      ...(keepSessionId ? { sessionId: { not: keepSessionId } } : {}),
    },
    data: { revokedAt: now },
  });
}
