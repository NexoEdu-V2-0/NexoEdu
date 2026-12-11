import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { Role, type LoginRequest, type LoginResponse, type SessionUser } from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { normalizeEmail } from '../../common/utils/normalize-email';
import { UsersRepository } from '../users/users.repository';
import { invalidCredentials, invalidSession } from './auth-errors';
import { PasswordHasher } from './password-hasher';
import { RefreshTokenRepository } from './refresh-token.repository';
import { TokenService } from './token.service';

type AuthAction = 'AUTH_LOGIN' | 'AUTH_LOGIN_FAILED' | 'AUTH_LOGOUT' | 'AUTH_REFRESH_REUSE';

interface AuthAudit {
  log(entry: { action: AuthAction; tenantId?: string | null }): Promise<void>;
}

/** Abre, rota y cierra sesiones a partir de la identidad registrada en Core. */
@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersRepository,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly passwords: PasswordHasher,
    private readonly tokens: TokenService,
    // TODO(T1.2): vincular este puerto al AuditService de Core.
    @Optional() @Inject('AUTH_AUDIT') private readonly audit?: AuthAudit,
  ) {}

  /** Abre una sesión válida o rechaza todas las credenciales inválidas con el mismo 401. */
  async login(input: LoginRequest, userAgent?: string) {
    const account = await this.users.findByEmail(normalizeEmail(input.email));
    const validPassword = await this.passwords.verify(input.password, account?.passwordHash);
    const user = validPassword ? await this.resolveUser(account) : null;
    if (!user) {
      await this.audit?.log({ action: 'AUTH_LOGIN_FAILED' });
      throw invalidCredentials();
    }

    const sessionId = randomUUID();
    const { value, ...refresh } = this.tokens.createRefreshToken();
    await this.refreshTokens.create(user.id, sessionId, {
      ...refresh,
      ip: RequestContext.get().ip,
      userAgent,
    });
    this.setActor(user, sessionId);
    await this.audit?.log({ action: 'AUTH_LOGIN', tenantId: user.tenantId });
    return {
      response: this.response(user, sessionId),
      refreshToken: value,
      expiresAt: refresh.expiresAt,
    };
  }

  /** Rota una renovación válida. Lanza 401 si venció, perdió acceso o se reutilizó. */
  async refresh(refreshToken?: string, userAgent?: string) {
    if (!refreshToken || !/^[A-Za-z0-9_-]{43}$/.test(refreshToken)) throw invalidSession();
    const previous = await this.refreshTokens.findByHash(
      this.tokens.hashRefreshToken(refreshToken),
    );
    if (!previous) throw invalidSession();

    const user = await this.resolveUser(await this.users.findById(previous.userId));
    const { value, ...refresh } = this.tokens.createRefreshToken();
    const replacement = user ? { ...refresh, ip: RequestContext.get().ip, userAgent } : null;
    const result = await this.refreshTokens.rotate(previous.userId, previous.id, replacement);
    if (result.kind === 'reuse') {
      if (user) this.setActor(user, previous.sessionId);
      await this.audit?.log({ action: 'AUTH_REFRESH_REUSE', tenantId: user?.tenantId });
    }
    if (result.kind !== 'rotated' || !user) throw invalidSession();
    return {
      response: this.response(user, previous.sessionId),
      refreshToken: value,
      expiresAt: refresh.expiresAt,
    };
  }

  /** Verifica el acceso y revoca la familia asociada al JWT. */
  async logout(authorization?: string): Promise<void> {
    const claims = this.tokens.verifyAuthorization(authorization);
    const user = await this.resolveUser(await this.users.findById(claims.sub));
    if (user) this.setActor(user, claims.sid);
    await this.refreshTokens.revokeSession(claims.sub, claims.sid);
    await this.audit?.log({ action: 'AUTH_LOGOUT', tenantId: user?.tenantId });
  }

  /** Devuelve la identidad actual de una sesión activa. Lanza 401 si ya no tiene acceso. */
  async me(authorization?: string): Promise<SessionUser> {
    const claims = this.tokens.verifyAuthorization(authorization);
    const user = await this.resolveUser(await this.users.findById(claims.sub));
    const active = await this.refreshTokens.isSessionActive(claims.sub, claims.sid);
    if (!active || !user || claims.tid !== user.tenantId || claims.role !== user.role)
      throw invalidSession();
    return user;
  }

  private async resolveUser(
    account: Awaited<ReturnType<UsersRepository['findById']>>,
  ): Promise<SessionUser | null> {
    if (account?.status !== 'ACTIVE') return null;

    const identity = { id: account.id, email: account.email, mustConsent: false };
    if (account.isSuperAdmin) {
      return { ...identity, role: Role.SUPER_ADMIN, tenantId: null, tenantName: null };
    }

    const membership = await this.users.findActiveMembershipWithTenant(account.id);
    if (membership?.tenant.status !== 'ACTIVE') return null;
    return {
      ...identity,
      role: membership.role,
      tenantId: membership.tenant.id,
      tenantName: membership.tenant.name,
    };
  }

  private setActor(user: SessionUser, sessionId: string): void {
    RequestContext.get().user = {
      id: user.id,
      role: user.role,
      tenantId: user.tenantId,
      sessionId,
    };
  }

  private response(user: SessionUser, sessionId: string): LoginResponse {
    return {
      accessToken: this.tokens.signAccessToken(user, sessionId),
      expiresIn: this.tokens.config.jwtAccessTtlSeconds,
      user,
    };
  }
}
