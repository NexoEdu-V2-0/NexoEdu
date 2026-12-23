import { generate } from 'otplib';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { LoginResponse, MfaChallengeResponse, MfaSetupResponse } from '@nexoedu/shared';
import { MfaService } from '../src/core/auth/mfa.service';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';
import { cleanUp } from './helpers/db';
import {
  createSchoolWithAdmin,
  createSuperAdmin,
  loginAs,
  type TestAccount,
} from './helpers/fixtures';

const users: string[] = [];
const tenants: string[] = [];
let ctx: TestApp;

beforeAll(async () => {
  // La suite hace muchos logins desde la misma IP: subimos los límites de HU-12.
  vi.stubEnv('THROTTLE_LOGIN_PER_MINUTE', '50');
  vi.stubEnv('THROTTLE_SENSITIVE_PER_MINUTE', '50');
  ctx = await createTestApp();
});

afterAll(async () => {
  try {
    if (ctx) await cleanUp(ctx, tenants, users);
  } finally {
    await closeTestApp(ctx);
  }
});

async function createAccount(): Promise<TestAccount> {
  const account = await createSuperAdmin(ctx);
  users.push(account.userId);
  return account;
}

const login = (account: TestAccount) =>
  ctx.api().post('/auth/login').send({ email: account.email, password: account.password });
const setup = (authorization: string, currentPassword: string) =>
  ctx.api().post('/auth/mfa/setup').set('Authorization', authorization).send({ currentPassword });
const verify = (authorization: string, code: string) =>
  ctx.api().post('/auth/mfa/verify').set('Authorization', authorization).send({ code });
const loginMfa = (mfaToken: string, code: string) =>
  ctx.api().post('/auth/login/mfa').send({ mfaToken, code });
const me = (authorization: string) => ctx.api().get('/me').set('Authorization', authorization);

/**
 * Código de la app del celular, `offset` intervalos de 30 s después del actual.
 * La API tolera uno de diferencia, así que no falla si cambia el intervalo en el camino.
 */
const codeFor = (secret: string, offset = 0) =>
  generate({ secret, epoch: Math.floor(Date.now() / 1000) + offset * 30 });

/** Un código que seguro no es ninguno de los que la API aceptaría ahora. */
async function wrongCode(secret: string): Promise<string> {
  const valid = await Promise.all([-1, 0, 1, 2].map((offset) => codeFor(secret, offset)));
  return ['000000', '111111', '222222', '333333', '444444'].find((code) => !valid.includes(code))!;
}

async function startSetup(account: TestAccount) {
  const authorization = await loginAs(ctx, account);
  const result = await setup(authorization, account.password).expect(200);
  const url = new URL((result.body as MfaSetupResponse).otpauthUrl);
  expect(url.protocol).toBe('otpauth:');
  expect(url.searchParams.get('issuer')).toBe('NexoEdu');
  return { authorization, secret: url.searchParams.get('secret')! };
}

/** Deja el MFA activo. Usa el intervalo anterior para que el actual sirva en el login. */
async function enableMfa(account: TestAccount) {
  const started = await startSetup(account);
  await verify(started.authorization, await codeFor(started.secret, -1)).expect(204);
  return started;
}

async function challenge(account: TestAccount): Promise<string> {
  const result = await login(account).expect(200);
  return (result.body as MfaChallengeResponse).mfaToken;
}

describe('MFA del superadmin', () => {
  it('pide la contraseña, no la activa sin verificar y guarda el secreto cifrado', async () => {
    const account = await createAccount();
    const authorization = await loginAs(ctx, account);

    const wrong = await setup(authorization, 'no es la clave').expect(400);
    expect(wrong.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: [{ field: 'currentPassword' }],
    });
    const early = await verify(authorization, '123456').expect(409);
    expect(early.body.code).toBe('MFA_NOT_SET_UP');

    const { secret } = await startSetup(account);
    const stored = await ctx.db.user.findUniqueOrThrow({ where: { id: account.userId } });
    expect(stored.mfaSecret).toMatch(/^v1:/);
    expect(stored.mfaSecret).not.toContain(secret);
    expect(stored.mfaEnabledAt).toBeNull();

    // Pendiente: el login sigue igual.
    const pending = await login(account).expect(200);
    expect(pending.body).toMatchObject({ user: { mfaEnabled: false } });
    expect(pending.headers['set-cookie']).toBeDefined();

    const bad = await verify(authorization, await wrongCode(secret)).expect(400);
    expect(bad.body).toMatchObject({ code: 'VALIDATION_FAILED', details: [{ field: 'code' }] });
  });

  it('activa, pide el código en el login y no deja repetirlo', async () => {
    const account = await createAccount();
    const { authorization, secret } = await enableMfa(account);
    expect((await me(authorization).expect(200)).body.mfaEnabled).toBe(true);
    const again = await setup(authorization, account.password).expect(409);
    expect(again.body.code).toBe('MFA_ALREADY_ENABLED');
    await verify(authorization, await codeFor(secret)).expect(409);

    const first = await login(account).expect(200);
    expect(first.body).toEqual({ mfaRequired: true, mfaToken: expect.any(String), expiresIn: 300 });
    expect(first.headers['set-cookie']).toBeUndefined();
    const { mfaToken } = first.body as MfaChallengeResponse;

    const wrong = await loginMfa(mfaToken, await wrongCode(secret)).expect(401);
    expect(wrong.body.code).toBe('MFA_CODE_INVALID');
    expect(wrong.headers['set-cookie']).toBeUndefined();

    const code = await codeFor(secret);
    const session = await loginMfa(mfaToken, code).expect(200);
    expect(session.body).toMatchObject({ user: { role: 'SUPER_ADMIN', mfaEnabled: true } });
    expect((session.headers['set-cookie'] as unknown as string[])[0]).toMatch(/^nx_refresh=/);
    await me(`Bearer ${(session.body as LoginResponse).accessToken}`).expect(200);

    const reused = await loginMfa(await challenge(account), code).expect(401);
    expect(reused.body.code).toBe('MFA_CODE_INVALID');

    const actions = await ctx.db.auditLog.findMany({
      where: { actorUserId: account.userId, action: { startsWith: 'AUTH_MFA' } },
    });
    expect(actions.map((row) => row.action).sort()).toEqual([
      'AUTH_MFA_ENABLED',
      'AUTH_MFA_FAILED',
      'AUTH_MFA_FAILED',
    ]);
  });

  it('tras 5 códigos errados de la cuenta rechaza hasta el correcto', async () => {
    const account = await createAccount();
    const { secret } = await enableMfa(account);
    const mfaToken = await challenge(account);
    const wrong = await wrongCode(secret);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await loginMfa(mfaToken, wrong).expect(401);
    }

    // Ni con un reto nuevo: el conteo es de la cuenta, no del mfaToken ni de la IP.
    const blocked = await loginMfa(await challenge(account), await codeFor(secret)).expect(429);
    expect(blocked.body).toMatchObject({
      code: 'RATE_LIMITED',
      message: 'Demasiados códigos errados. Espera unos minutos y vuelve a iniciar sesión.',
    });
    expect(blocked.headers['set-cookie']).toBeUndefined();
  });

  it('de dos peticiones simultáneas con el mismo código solo entra una', async () => {
    const account = await createAccount();
    const { secret } = await enableMfa(account);
    const mfaToken = await challenge(account);
    const code = await codeFor(secret);
    const results = await Promise.all([loginMfa(mfaToken, code), loginMfa(mfaToken, code)]);
    expect(results.map((response) => response.status).sort()).toEqual([200, 401]);
  });

  it('no intercambia el mfaToken con el access token', async () => {
    const account = await createAccount();
    const { authorization, secret } = await enableMfa(account);
    const mfaToken = await challenge(account);
    await me(`Bearer ${mfaToken}`).expect(401);
    const access = authorization.slice('Bearer '.length);
    const result = await loginMfa(access, await codeFor(secret)).expect(401);
    expect(result.body.code).toBe('UNAUTHORIZED');
  });

  it('solo deja configurar al superadmin y no cambia el login del admin de colegio', async () => {
    const superAdmin = await loginAs(ctx, await createAccount());
    const school = await createSchoolWithAdmin(ctx, superAdmin, 'M');
    tenants.push(school.id);
    const result = await login(school.admin).expect(200);
    expect(result.body.user).not.toHaveProperty('mfaEnabled');
    const admin = `Bearer ${(result.body as LoginResponse).accessToken}`;
    await setup(admin, school.admin.password).expect(403);
    await verify(admin, '123456').expect(403);
  });

  it('el soporte la quita, cierra las sesiones y queda en la auditoría', async () => {
    const account = await createAccount();
    const { authorization } = await enableMfa(account);
    expect(await ctx.app.get(MfaService).disableByEmail(account.email.toUpperCase())).toBe(true);

    const stored = await ctx.db.user.findUniqueOrThrow({ where: { id: account.userId } });
    expect(stored).toMatchObject({ mfaSecret: null, mfaEnabledAt: null, mfaLastUsedStep: null });
    await me(authorization).expect(401);
    expect((await login(account).expect(200)).body).toHaveProperty('accessToken');
    const rows = await ctx.db.auditLog.findMany({
      where: { entityId: account.userId, action: 'AUTH_MFA_DISABLED' },
    });
    expect(rows).toMatchObject([{ actorUserId: null, metadata: { source: 'support-script' } }]);
  });
});
