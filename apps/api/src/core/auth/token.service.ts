import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role, type SessionUser } from '@nexoedu/shared';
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
