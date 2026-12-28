import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  Role,
  type LoginMfaRequest,
  type LoginRequest,
  type LoginResponse,
  type SessionUser,
} from '@nexoedu/shared';
import {
  RequestContext,
  runWithRequestContext,
  type RequestContextData,
} from '../../common/context/request-context';
import { AlertService } from '../../infrastructure/alerts/alert.service';
import { ConsentsService } from '../../modules/consents/consents.service';
import { normalizeEmail } from '../../common/utils/normalize-email';
import { AuditService } from '../audit/audit.service';
import { UsersRepository } from '../users/users.repository';
import {
  accountWithdrawn,
  invalidCredentials,
  invalidSession,
  mfaCodeInvalid,
  mfaLockedOut,
} from './auth-errors';
import { isMfaLockedOut, MFA_FAILURE_WINDOW_MS, mfaState } from './mfa.rules';
import { MfaService } from './mfa.service';
import { PasswordHasher } from './password-hasher';
import { RefreshTokenRepository } from './refresh-token.repository';
import { SessionStudentRepository } from './session-student.repository';
import { isWithdrawnMembership, toDisplayName } from './session.rules';
import { TokenService } from './token.service';

/** Abre, rota y cierra sesiones a partir de la identidad registrada en Core. */
@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersRepository,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly passwords: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    private readonly consents: ConsentsService,
    private readonly alerts: AlertService,
    private readonly sessionStudents: SessionStudentRepository,
    private readonly mfa: MfaService,
  ) {}

  /**
   * Abre una sesión válida o rechaza todas las credenciales inválidas con el mismo 401.
   * La única excepción es el estudiante retirado que escribió bien su contraseña: a él
   * le explica por qué no entra (401 `ACCOUNT_WITHDRAWN`).
   * A un superadmin con MFA activo no le abre sesión: le devuelve el reto del código.
   */
  async login(input: LoginRequest, userAgent?: string) {
    const account = await this.users.findByEmail(normalizeEmail(input.email));
    const validPassword = await this.passwords.verify(input.password, account?.passwordHash);
    const user = validPassword ? await this.resolveUser(account) : null;
    if (!user || !account?.passwordHash) {
      // Si el correo existe guardamos la cuenta (útil para detectar ataques a un usuario);
      // el correo escrito nunca va en metadata porque puede ser cualquier texto.
      await this.audit.log({ action: 'AUTH_LOGIN_FAILED', actorUserId: account?.id ?? null });
      await this.alerts.recordSecurityEvent('LOGIN_FAILED');
      if (validPassword && account && (await this.isWithdrawnStudent(account)))
        throw accountWithdrawn();
      throw invalidCredentials();
    }

    // mfaEnabled solo viene para el superadmin. La auditoría del login se escribe
    // cuando pase el segundo paso, no aquí.
    if (user.mfaEnabled) return this.tokens.createMfaChallenge(user.id);
    return this.openSession(user, account.passwordHash, userAgent);
  }

  /**
   * Segundo paso del login con MFA: cambia el reto y el código por una sesión.
   * @throws 401 `UNAUTHORIZED` si el reto no vale o la cuenta ya no lo necesita,
   *   401 `MFA_CODE_INVALID` si el código es errado, venció o ya se usó, y
   *   429 `RATE_LIMITED` si la cuenta acumuló demasiados códigos errados.
   */
  async loginWithMfa(input: LoginMfaRequest, userAgent?: string) {
    const account = await this.users.findById(this.tokens.verifyMfaToken(input.mfaToken));
    const user = await this.resolveUser(account);
    if (!account?.passwordHash || !user?.mfaEnabled) throw invalidSession();

    const since = new Date(Date.now() - MFA_FAILURE_WINDOW_MS);
    const failures = await this.audit.countRecent('AUTH_MFA_FAILED', account.id, since);
    if (isMfaLockedOut(failures)) {
      // No se audita otro AUTH_MFA_FAILED: cada intento alargaría el bloqueo y
      // quien tenga la contraseña podría dejar por fuera al superadmin sin parar.
      await this.alerts.recordSecurityEvent('LOGIN_FAILED');
      throw mfaLockedOut();
    }

    if (!(await this.mfa.useLoginCode(account, input.code))) {
      // Quien llega aquí ya acertó la contraseña: es la señal más fuerte de un ataque.
      await this.audit.log({ action: 'AUTH_MFA_FAILED', actorUserId: account.id });
      await this.alerts.recordSecurityEvent('LOGIN_FAILED');
      throw mfaCodeInvalid();
    }
    return this.openSession(user, account.passwordHash, userAgent);
  }

  /** Abre la sesión de la cuenta que el flujo de activación acaba de habilitar. */
  async openActivatedSession(userId: string, passwordHash: string, userAgent?: string) {
    const user = await this.resolveUser(await this.users.findById(userId));
    if (!user) throw invalidSession();
    return this.openSession(user, passwordHash, userAgent);
  }

  private async openSession(user: SessionUser, passwordHash: string, userAgent?: string) {
    const sessionId = randomUUID();
    const { value, ...refresh } = this.tokens.createRefreshToken();
    const opened = await this.refreshTokens.create(
      user.id,
      sessionId,
      {
        ...refresh,
        ip: RequestContext.get().ip,
        userAgent,
      },
      passwordHash,
    );
    if (!opened) throw invalidCredentials();
    this.setActor(user, sessionId);
    await this.audit.log({ action: 'AUTH_LOGIN', tenantId: user.tenantId });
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
      await this.audit.log({ action: 'AUTH_REFRESH_REUSE', tenantId: user?.tenantId });
    }
    if (result.kind !== 'rotated' || !user) throw invalidSession();
    return {
      response: this.response(user, previous.sessionId),
      refreshToken: value,
      expiresAt: refresh.expiresAt,
    };
  }

  /** Revoca la familia de la identidad autenticada por el guard. */
  async logout({ id, sessionId }: NonNullable<RequestContextData['user']>): Promise<void> {
    const user = await this.resolveUser(await this.users.findById(id), false);
    if (user) this.setActor(user, sessionId);
    await this.refreshTokens.revokeSession(id, sessionId);
    await this.audit.log({ action: 'AUTH_LOGOUT', tenantId: user?.tenantId });
  }

  /** Devuelve la identidad actual de una sesión activa. Lanza 401 si ya no tiene acceso. */
  async me({
    id,
    sessionId,
    tenantId,
    role,
  }: NonNullable<RequestContextData['user']>): Promise<SessionUser> {
    const user = await this.resolveUser(await this.users.findById(id));
    const active = await this.refreshTokens.isSessionActive(id, sessionId);
    if (!active || !user || tenantId !== user.tenantId || role !== user.role)
      throw invalidSession();
    return user;
  }

  /** Dice si la cuenta sigue activa, pero su último colegio la retiró. */
  private async isWithdrawnStudent({ id, status }: { id: string; status: string }) {
    if (status !== 'ACTIVE') return false;
    return isWithdrawnMembership(await this.users.findLatestMembership(id));
  }

  private async resolveUser(
    account: Awaited<ReturnType<UsersRepository['findById']>>,
    loadStudentData = true,
  ): Promise<SessionUser | null> {
    if (account?.status !== 'ACTIVE') return null;

    const identity = {
      id: account.id,
      email: account.email,
      mustConsent: false,
      // Solo el estudiante tiene nombre guardado (en el colegio). El admin y el
      // superadmin no, porque public.users no guarda nombre: la web muestra el correo.
      displayName: null as string | null,
    };
    if (account.isSuperAdmin) {
      return {
        ...identity,
        role: Role.SUPER_ADMIN,
        tenantId: null,
        tenantName: null,
        mfaEnabled: mfaState(account) === 'ENABLED',
      };
    }

    const membership = await this.users.findActiveMembershipWithTenant(account.id);
    if (membership?.tenant.status !== 'ACTIVE') return null;
    const tenant = {
      id: membership.tenant.id,
      schemaName: membership.tenant.schemaName,
      accessMode: 'NORMAL',
    } as const;
    // El cierre de sesión solo necesita el colegio: no lee consentimiento ni nombre.
    if (loadStudentData && membership.role === Role.STUDENT) {
      // Los datos del estudiante viven en el schema de su colegio: se leen con el
      // colegio de su membresía, nunca con uno que mande el cliente.
      await runWithRequestContext({ ...RequestContext.get(), tenant }, async () => {
        identity.mustConsent = await this.consents.mustConsent(account.id);
        const names = await this.sessionStudents.findNames(account.id);
        identity.displayName = names ? toDisplayName(names.firstNames, names.lastNames) : null;
      });
    }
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
