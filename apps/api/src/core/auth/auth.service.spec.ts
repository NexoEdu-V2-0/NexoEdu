import { ErrorCode, Role } from '@nexoedu/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runWithRequestContext } from '../../common/context/request-context';
import type { AlertService } from '../../infrastructure/alerts/alert.service';
import type { ConsentsService } from '../../modules/consents/consents.service';
import type { AuditService } from '../audit/audit.service';
import type { UsersRepository } from '../users/users.repository';
import { AuthService } from './auth.service';
import type { MfaService } from './mfa.service';
import type { PasswordHasher } from './password-hasher';
import type { RefreshTokenRepository } from './refresh-token.repository';
import type { SessionStudentRepository } from './session-student.repository';
import type { TokenService } from './token.service';

const superAdmin = {
  id: 'u1',
  email: 'sa@example.test',
  status: 'ACTIVE',
  isSuperAdmin: true,
  passwordHash: 'hash',
  mfaSecret: 'v1:x' as string | null,
  mfaEnabledAt: new Date() as Date | null,
  mfaLastUsedStep: null,
};
const users = {
  findByEmail: vi.fn(),
  findById: vi.fn(),
  findActiveMembershipWithTenant: vi.fn(),
  findLatestMembership: vi.fn(),
};
const refreshTokens = { create: vi.fn() };
const tokens = {
  createMfaChallenge: vi.fn(),
  verifyMfaToken: vi.fn(),
  createRefreshToken: vi.fn(),
  signAccessToken: vi.fn(),
  config: { jwtAccessTtlSeconds: 900 },
};
const audit = { log: vi.fn(), countRecent: vi.fn() };
const alerts = { recordSecurityEvent: vi.fn() };
const mfa = { useLoginCode: vi.fn() };
const passwords = { verify: vi.fn() };
const service = new AuthService(
  users as unknown as UsersRepository,
  refreshTokens as unknown as RefreshTokenRepository,
  passwords as unknown as PasswordHasher,
  tokens as unknown as TokenService,
  audit as unknown as AuditService,
  {} as ConsentsService,
  alerts as unknown as AlertService,
  {} as SessionStudentRepository,
  mfa as unknown as MfaService,
);

const inRequest = <T>(run: () => Promise<T>) =>
  runWithRequestContext({ correlationId: 'c1', ip: '127.0.0.1' }, run);
const login = () => inRequest(() => service.login({ email: superAdmin.email, password: 'x' }));
const loginMfa = () => inRequest(() => service.loginWithMfa({ mfaToken: 't', code: '123456' }));
const challenge = { mfaRequired: true, mfaToken: 'reto', expiresIn: 300 };

beforeEach(() => {
  vi.clearAllMocks();
  users.findByEmail.mockResolvedValue(superAdmin);
  users.findById.mockResolvedValue(superAdmin);
  passwords.verify.mockResolvedValue(true);
  refreshTokens.create.mockResolvedValue(true);
  tokens.createMfaChallenge.mockReturnValue(challenge);
  tokens.verifyMfaToken.mockReturnValue('u1');
  tokens.createRefreshToken.mockReturnValue({ value: 'r', tokenHash: 'h', expiresAt: new Date() });
  tokens.signAccessToken.mockReturnValue('acceso');
  mfa.useLoginCode.mockResolvedValue(true);
  audit.countRecent.mockResolvedValue(0);
});

describe('login y MFA', () => {
  it('a un superadmin con MFA le entrega el reto y no abre sesión', async () => {
    expect(await login()).toEqual(challenge);
    expect(refreshTokens.create).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('abre sesión normal sin MFA o con la configuración sin verificar', async () => {
    for (const mfaSecret of [null, 'v1:x']) {
      users.findByEmail.mockResolvedValue({ ...superAdmin, mfaSecret, mfaEnabledAt: null });
      expect(await login()).toMatchObject({ response: { user: { mfaEnabled: false } } });
    }
    expect(tokens.createMfaChallenge).not.toHaveBeenCalled();
  });

  it('no le pide MFA a un admin de colegio ni le agrega mfaEnabled', async () => {
    users.findByEmail.mockResolvedValue({ ...superAdmin, isSuperAdmin: false });
    users.findActiveMembershipWithTenant.mockResolvedValue({
      role: Role.INSTITUTION_ADMIN,
      tenant: { id: 't1', name: 'IED', status: 'ACTIVE', schemaName: 'tenant_000000000000' },
    });
    const result = await login();
    expect(result).toMatchObject({ response: { user: { role: Role.INSTITUTION_ADMIN } } });
    expect(result).not.toHaveProperty('response.user.mfaEnabled');
    expect(tokens.createMfaChallenge).not.toHaveBeenCalled();
  });

  it('con el código correcto abre la sesión', async () => {
    expect(await loginMfa()).toMatchObject({ response: { accessToken: 'acceso' } });
    expect(audit.log).toHaveBeenCalledWith({ action: 'AUTH_LOGIN', tenantId: null });
  });

  it('con el código errado audita, cuenta para las alertas y responde 401', async () => {
    mfa.useLoginCode.mockResolvedValue(false);
    await expect(loginMfa()).rejects.toMatchObject({
      response: { code: ErrorCode.MFA_CODE_INVALID },
    });
    expect(audit.log).toHaveBeenCalledWith({ action: 'AUTH_MFA_FAILED', actorUserId: 'u1' });
    expect(alerts.recordSecurityEvent).toHaveBeenCalledWith('LOGIN_FAILED');
    expect(refreshTokens.create).not.toHaveBeenCalled();
  });

  it('con 5 códigos errados recientes responde 429 sin revisar el código', async () => {
    audit.countRecent.mockResolvedValue(5);
    await expect(loginMfa()).rejects.toMatchObject({
      status: 429,
      response: { code: ErrorCode.RATE_LIMITED },
    });
    expect(audit.countRecent).toHaveBeenCalledWith('AUTH_MFA_FAILED', 'u1', expect.any(Date));
    expect(mfa.useLoginCode).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
    expect(alerts.recordSecurityEvent).toHaveBeenCalledWith('LOGIN_FAILED');
    expect(refreshTokens.create).not.toHaveBeenCalled();
  });

  it('rechaza el reto si la cuenta ya no está activa o no tiene MFA', async () => {
    for (const account of [
      { ...superAdmin, status: 'DISABLED' },
      { ...superAdmin, mfaEnabledAt: null },
    ]) {
      users.findById.mockResolvedValue(account);
      await expect(loginMfa()).rejects.toMatchObject({
        response: { code: ErrorCode.UNAUTHORIZED },
      });
    }
    expect(mfa.useLoginCode).not.toHaveBeenCalled();
  });
});

describe('login de un estudiante retirado', () => {
  beforeEach(() => {
    users.findByEmail.mockResolvedValue({ ...superAdmin, isSuperAdmin: false });
    users.findActiveMembershipWithTenant.mockResolvedValue(null);
    users.findLatestMembership.mockResolvedValue({
      role: Role.STUDENT,
      status: 'DISABLED',
      endReason: 'WITHDRAWN',
    });
  });

  it('con su contraseña correcta le explica que está retirado y no abre sesión', async () => {
    await expect(login()).rejects.toMatchObject({
      response: { statusCode: 401, code: ErrorCode.ACCOUNT_WITHDRAWN },
    });
    expect(refreshTokens.create).not.toHaveBeenCalled();
    expect(audit.log).toHaveBeenCalledWith({ action: 'AUTH_LOGIN_FAILED', actorUserId: 'u1' });
  });

  it('con la contraseña errada responde el mensaje genérico, sin revelar el retiro', async () => {
    passwords.verify.mockResolvedValue(false);
    await expect(login()).rejects.toMatchObject({
      response: { code: ErrorCode.INVALID_CREDENTIALS },
    });
    expect(users.findLatestMembership).not.toHaveBeenCalled();
  });

  it('una cuenta desactivada tampoco revela el retiro', async () => {
    users.findByEmail.mockResolvedValue({
      ...superAdmin,
      isSuperAdmin: false,
      status: 'DISABLED',
    });
    await expect(login()).rejects.toMatchObject({
      response: { code: ErrorCode.INVALID_CREDENTIALS },
    });
  });
});
