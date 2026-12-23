import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role, type MfaChallengeResponse, type SessionUser } from '@nexoedu/shared';
import { isUUID } from 'class-validator';
import { loadAuthConfig } from '../../config/env';
import { invalidSession } from './auth-errors';

/** Claims que identifican la sesión en un access token válido. */
export interface AccessClaims {
  sub: string;
  sid: string;
  role: Role;
  tid: string | null;
}

const MFA_TOKEN_TTL_SECONDS = 300;

/** Emite y verifica JWT y prepara tokens opacos de renovación. */
@Injectable()
export class TokenService {
  readonly config = loadAuthConfig();

  constructor(private readonly jwt: JwtService) {}

  /** Firma el acceso temporal del usuario y lo vincula con la familia de renovación. */
  signAccessToken(user: SessionUser, sessionId: string): string {
    return this.jwt.sign({ sub: user.id, sid: sessionId, role: user.role, tid: user.tenantId });
  }

  /** Verifica el JWT Bearer y sus claims. Lanza 401 si la sesión es inválida. */
  verifyAuthorization(authorization?: string): AccessClaims {
    const token = /^Bearer (\S+)$/i.exec(authorization ?? '')?.[1];
    if (!token) throw invalidSession();

    try {
      const claims = this.jwt.verify<AccessClaims & { exp?: number }>(token);
      if (
        !Number.isFinite(claims.exp) ||
        !isUUID(claims.sub) ||
        !isUUID(claims.sid) ||
        !Object.values(Role).includes(claims.role) ||
        (claims.role === Role.SUPER_ADMIN ? claims.tid !== null : !isUUID(claims.tid))
      ) {
        throw invalidSession();
      }
      return claims;
    } catch {
      throw invalidSession();
    }
  }

  /**
   * Arma el reto que recibe un superadmin con MFA en vez de la sesión. El token
   * lleva su propia audiencia, así el guard de sesión lo rechaza.
   */
  createMfaChallenge(userId: string): MfaChallengeResponse {
    const mfaToken = this.jwt.sign(
      { sub: userId, purpose: 'mfa' },
      { audience: this.mfaAudience(), expiresIn: MFA_TOKEN_TTL_SECONDS },
    );
    return { mfaRequired: true, mfaToken, expiresIn: MFA_TOKEN_TTL_SECONDS };
  }

  /** Devuelve el id de la cuenta de un `mfaToken` vigente. Lanza 401 si no lo es. */
  verifyMfaToken(token: string): string {
    try {
      const claims = this.jwt.verify<{ sub: string; purpose: string; exp?: number }>(token, {
        audience: this.mfaAudience(),
      });
      if (!Number.isFinite(claims.exp) || !isUUID(claims.sub) || claims.purpose !== 'mfa') {
        throw invalidSession();
      }
      return claims.sub;
    } catch {
      throw invalidSession();
    }
  }

  private mfaAudience(): string {
    return `${this.config.jwtAudience}:mfa`;
  }

  /** Devuelve el token de renovación, su hash y la fecha de vencimiento. */
  createRefreshToken() {
    const value = randomBytes(32).toString('base64url');
    const tokenHash = this.hashRefreshToken(value);
    const expiresAt = new Date(Date.now() + this.config.refreshTokenTtlDays * 86_400_000);
    return { value, tokenHash, expiresAt };
  }

  /** Devuelve el SHA-256 hexadecimal de un token de renovación. */
  hashRefreshToken(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }
}
