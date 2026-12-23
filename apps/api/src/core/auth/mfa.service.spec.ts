import { ErrorCode, Role } from '@nexoedu/shared';
import { generate, generateSecret } from 'otplib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../audit/audit.service';
import type { UsersRepository } from '../users/users.repository';
import { loadMfaConfig } from '../../config/env';
import { decryptSecret, encryptSecret } from './mfa-secret-cipher';
import type { MfaRepository } from './mfa.repository';
import { MfaService } from './mfa.service';
import type { PasswordHasher } from './password-hasher';

const key = loadMfaConfig({}).encryptionKey;
const secret = generateSecret();
const current = { id: 'u1', role: Role.SUPER_ADMIN, tenantId: null, sessionId: 's1' };
const disabled = {
  id: 'u1',
  email: 'sa@example.test',
  status: 'ACTIVE',
  isSuperAdmin: true,
  passwordHash: 'hash',
  mfaSecret: null as string | null,
  mfaEnabledAt: null as Date | null,
  mfaLastUsedStep: null as number | null,
};
const pending = { ...disabled, mfaSecret: encryptSecret(secret, key) };
const enabled = { ...pending, mfaEnabledAt: new Date() };

const users = { findById: vi.fn(), findByEmail: vi.fn() };
const repository = {
  savePendingSecret: vi.fn(),
  enable: vi.fn(),
  claimStep: vi.fn(),
  disable: vi.fn(),
};
const passwords = { verify: vi.fn() };
const audit = { log: vi.fn() };
const service = new MfaService(
  users as unknown as UsersRepository,
  repository as unknown as MfaRepository,
  passwords as unknown as PasswordHasher,
  audit as unknown as AuditService,
);

/** El código de la app en este momento. */
const currentCode = () => generate({ secret });

beforeEach(() => {
  vi.resetAllMocks();
  users.findById.mockResolvedValue(disabled);
  passwords.verify.mockResolvedValue(true);
  repository.savePendingSecret.mockResolvedValue(true);
  repository.enable.mockResolvedValue(true);
  repository.claimStep.mockResolvedValue(true);
});

describe('setup', () => {
  it('guarda el secreto cifrado y lo entrega solo en la URI', async () => {
    const { otpauthUrl } = await service.setup(current, 'clave');
    const url = new URL(otpauthUrl);
    expect(url.searchParams.get('issuer')).toBe('NexoEdu');
    expect(decodeURIComponent(url.pathname)).toContain(disabled.email);
    const stored = repository.savePendingSecret.mock.calls[0]![1] as string;
    expect(decryptSecret(stored, key)).toBe(url.searchParams.get('secret'));
  });

  it('rechaza una contraseña errada y un MFA ya activo', async () => {
    passwords.verify.mockResolvedValueOnce(false);
    await expect(service.setup(current, 'mala')).rejects.toMatchObject({
      response: { code: ErrorCode.VALIDATION_FAILED, details: [{ field: 'currentPassword' }] },
    });
    users.findById.mockResolvedValue(enabled);
    await expect(service.setup(current, 'clave')).rejects.toMatchObject({
      response: { code: ErrorCode.MFA_ALREADY_ENABLED },
    });
    expect(repository.savePendingSecret).not.toHaveBeenCalled();
  });
});

describe('verify', () => {
  it('activa con el código correcto', async () => {
    users.findById.mockResolvedValue(pending);
    await service.verify(current, await currentCode());
    expect(repository.enable).toHaveBeenCalledWith(
      'u1',
      pending.mfaSecret,
      expect.any(Number),
      expect.any(Function),
    );
  });

  it('distingue sin setup, ya activo y código errado', async () => {
    await expect(service.verify(current, '000000')).rejects.toMatchObject({
      response: { code: ErrorCode.MFA_NOT_SET_UP },
    });
    users.findById.mockResolvedValue(enabled);
    await expect(service.verify(current, '000000')).rejects.toMatchObject({
      response: { code: ErrorCode.MFA_ALREADY_ENABLED },
    });
    users.findById.mockResolvedValue(pending);
    await expect(service.verify(current, 'abc')).rejects.toMatchObject({
      response: { code: ErrorCode.VALIDATION_FAILED, details: [{ field: 'code' }] },
    });
    expect(repository.enable).not.toHaveBeenCalled();
  });
});

describe('useLoginCode', () => {
  it('quema el intervalo del código correcto', async () => {
    expect(await service.useLoginCode(enabled, await currentCode())).toBe(true);
    expect(repository.claimStep).toHaveBeenCalledOnce();
  });

  it('niega sin MFA activo, con código mal formado o ya usado', async () => {
    const code = await currentCode();
    expect(await service.useLoginCode(pending, code)).toBe(false);
    expect(await service.useLoginCode(enabled, '12345')).toBe(false);
    const used = { ...enabled, mfaLastUsedStep: Math.floor(Date.now() / 30_000) + 1 };
    expect(await service.useLoginCode(used, code)).toBe(false);
    expect(repository.claimStep).not.toHaveBeenCalled();
    // Otra petición se quedó con el intervalo primero.
    repository.claimStep.mockResolvedValue(false);
    expect(await service.useLoginCode(enabled, code)).toBe(false);
  });
});

describe('disableByEmail', () => {
  it('solo actúa sobre un superadmin existente', async () => {
    users.findByEmail.mockResolvedValue(null);
    expect(await service.disableByEmail('nadie@example.test')).toBe(false);
    users.findByEmail.mockResolvedValue({ ...enabled, isSuperAdmin: false });
    expect(await service.disableByEmail('admin@example.test')).toBe(false);
    expect(repository.disable).not.toHaveBeenCalled();

    users.findByEmail.mockResolvedValue(enabled);
    expect(await service.disableByEmail('  SA@Example.test ')).toBe(true);
    expect(users.findByEmail).toHaveBeenLastCalledWith('sa@example.test');
    expect(repository.disable).toHaveBeenCalledWith('u1', expect.any(Function));
  });
});
