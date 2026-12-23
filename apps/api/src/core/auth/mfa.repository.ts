import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/core/client';
import { CorePrismaService } from '../prisma/core-prisma.service';
import { lockAuthUser } from './auth-lock';

type OnChange = (tx: Prisma.TransactionClient) => Promise<void>;

/**
 * Escribe las columnas de MFA de `public.users`. Cada cambio lleva su condición en
 * el WHERE para que dos peticiones simultáneas no se salten las reglas.
 */
@Injectable()
export class MfaRepository {
  constructor(private readonly prisma: CorePrismaService) {}

  /** Guarda un secreto sin verificar. Devuelve false si el MFA ya estaba activo. */
  async savePendingSecret(userId: string, encryptedSecret: string): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, mfaEnabledAt: null },
      data: { mfaSecret: encryptedSecret, mfaLastUsedStep: null },
    });
    return count === 1;
  }

  /**
   * Activa el MFA solo si el secreto sigue siendo el que se verificó.
   * `onEnabled` corre en la misma transacción. Devuelve false si no cambió nada.
   */
  enable(
    userId: string,
    encryptedSecret: string,
    step: number,
    onEnabled: OnChange,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id: userId, mfaSecret: encryptedSecret, mfaEnabledAt: null },
        data: { mfaEnabledAt: new Date(), mfaLastUsedStep: step },
      });
      if (count !== 1) return false;
      await onEnabled(tx);
      return true;
    });
  }

  /**
   * Marca un intervalo como usado. Es lo que de verdad impide repetir un código:
   * de dos peticiones con el mismo, solo una encuentra la fila sin ese intervalo.
   */
  async claimStep(userId: string, encryptedSecret: string, step: number): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      where: {
        id: userId,
        mfaSecret: encryptedSecret,
        mfaEnabledAt: { not: null },
        OR: [{ mfaLastUsedStep: null }, { mfaLastUsedStep: { lt: step } }],
      },
      data: { mfaLastUsedStep: step },
    });
    return count === 1;
  }

  /** Quita el MFA y revoca todas las sesiones de la cuenta en una sola transacción. */
  async disable(userId: string, onDisabled: OnChange): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockAuthUser(tx, userId);
      await tx.user.update({
        where: { id: userId },
        data: { mfaSecret: null, mfaEnabledAt: null, mfaLastUsedStep: null },
      });
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await onDisabled(tx);
    });
  }
}
