import { BadRequestException, Injectable } from '@nestjs/common';
import { ErrorCode } from '@nexoedu/shared';
import { createHash, randomBytes } from 'node:crypto';
import type { OneTimeTokenPurpose } from '../../generated/core/client';
import { invalidActivationLink } from './activation-errors';
import { OneTimeTokenRepository } from './one-time-token.repository';

/** El enlace de activación vale 72 horas (sprint-1, T1.8). */
export const ACTIVATION_TOKEN_TTL_MS = 72 * 60 * 60 * 1000;

/**
 * SHA-256 en hexadecimal: es lo único que guardamos del token (AGENTS §12).
 * @param token token en claro.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Tokens de un solo uso para activar la cuenta y recuperar la contraseña
 * (contratos.md §7). El token en claro solo existe en el enlace del correo;
 * en la base queda su hash, así que una copia de la base no sirve para entrar.
 */
@Injectable()
export class OneTimeTokenService {
  constructor(private readonly repository: OneTimeTokenRepository) {}

  /**
   * Crea un token nuevo y cierra los anteriores del mismo propósito.
   * @param userId dueño del token.
   * @param purpose para qué sirve (ACTIVATION o PASSWORD_RESET).
   * @param ttlMs cuánto dura, en milisegundos.
   * @param deliver entrega opcional del enlace; si falla, se cierra solo el token emitido.
   * @returns el token en claro; no se puede volver a obtener después.
   */
  async issue(
    userId: string,
    purpose: OneTimeTokenPurpose,
    ttlMs: number,
    deliver?: (token: string) => Promise<void>,
  ): Promise<string> {
    // 32 bytes aleatorios en base64url: cabe en una URL sin escapar nada.
    const token = randomBytes(32).toString('base64url');
    const tokenHash = hashToken(token);
    const replaced = await this.repository.replace(
      userId,
      purpose,
      tokenHash,
      new Date(Date.now() + ttlMs),
      purpose === 'ACTIVATION' ? 'PENDING_ACTIVATION' : 'ACTIVE',
    );
    if (!replaced) throw invalidActivationLink();
    if (deliver) {
      try {
        await deliver(token);
      } catch (error) {
        await this.repository.closeByHash(tokenHash);
        throw error;
      }
    }
    return token;
  }

  /**
   * Usa un token: si es válido lo marca como usado y devuelve su usuario.
   * @throws BadRequestException (400) si no existe, ya se usó, venció o es de otro propósito.
   */
  async consume(token: string, purpose: OneTimeTokenPurpose): Promise<string> {
    const userId = await this.repository.markUsed(hashToken(token), purpose, new Date());
    if (!userId) {
      // Mismo mensaje para todos los casos: no le decimos a nadie si el token existió.
      throw new BadRequestException({
        statusCode: 400,
        code: ErrorCode.VALIDATION_FAILED,
        message: 'El enlace no es válido o ya venció.',
      });
    }
    return userId;
  }

  /** Indica si el usuario ya tiene un enlace vigente de ese propósito. */
  hasValid(userId: string, purpose: OneTimeTokenPurpose): Promise<boolean> {
    return this.repository.hasValid(userId, purpose, new Date());
  }

  /** Invalida los enlaces vigentes del usuario, por ejemplo si el correo no salió. */
  revokeAll(userId: string, purpose: OneTimeTokenPurpose): Promise<void> {
    return this.repository.closeAll(userId, purpose);
  }
}
