import { randomUUID } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoginResponse } from '@nexoedu/shared';
import { hashToken } from '../src/core/auth/one-time-token.service';
import { MailService } from '../src/infrastructure/mail/mail.service';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';
import { cleanUp } from './helpers/db';
import { createSuperAdmin, type TestAccount } from './helpers/fixtures';

const users: string[] = [];
const mail = vi.fn<MailService['send']>();
const newPassword = 'Nubes violetas sobre el río 27';
let ctx: TestApp;

beforeAll(async () => {
  vi.stubEnv('JWT_ACCESS_TTL_SECONDS', '900');
  ctx = await createTestApp();
  vi.spyOn(ctx.app.get(MailService), 'send').mockImplementation(mail);
});

beforeEach(() => {
  mail.mockReset();
  mail.mockResolvedValue(undefined);
});

afterAll(async () => {
  try {
    if (ctx) await cleanUp(ctx, [], users);
  } finally {
    await closeTestApp(ctx);
  }
});

async function createAccount(): Promise<TestAccount> {
  const account = await createSuperAdmin(ctx);
  users.push(account.userId);
  return account;
}

const forgot = (email: string) => ctx.api().post('/auth/forgot-password').send({ email });
const reset = (token: string, password = newPassword) =>
  ctx.api().post('/auth/reset-password').send({ token, newPassword: password });
const login = (account: TestAccount, password = account.password) =>
  ctx.api().post('/auth/login').send({ email: account.email, password });
const refresh = (cookie: string) => ctx.api().post('/auth/refresh').set('Cookie', cookie);

async function session(account: TestAccount, password?: string) {
  const result = await login(account, password).expect(200);
  return {
    authorization: `Bearer ${(result.body as LoginResponse).accessToken}`,
    cookie: (result.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!,
  };
}

async function resetToken(email: string, index = 0): Promise<string> {
  return vi.waitFor(() => {
    const delivery = mail.mock.calls[index]?.[0];
    expect(delivery).toMatchObject({ to: email, template: 'PASSWORD_RESET' });
    const url = new URL(delivery!.data.resetUrl!);
    expect(url.origin).toBe('http://web.test');
    const match = /^\/reset-password\/([A-Za-z0-9_-]{43})$/.exec(url.pathname);
    expect(match).not.toBeNull();
    return match![1]!;
  });
}

describe('Recuperación de contraseña', () => {
  it('devuelve el mismo 202 para cualquier correo válido y guarda solo el hash por una hora', async () => {
    const account = await createAccount();
    const missing = await forgot(`${randomUUID()}@example.test`).expect(202);
    const before = Date.now();
    const known = await forgot(` ${account.email.toUpperCase()} `).expect(202);
    expect(known.body).toEqual(missing.body);
    expect(await resetToken(account.email)).toHaveLength(43);
    expect(mail).toHaveBeenCalledTimes(1);
    const token = await resetToken(account.email);
    const record = await ctx.db.oneTimeToken.findUniqueOrThrow({
      where: { tokenHash: hashToken(token) },
    });
    expect(record).toMatchObject({
      userId: account.userId,
      purpose: 'PASSWORD_RESET',
      usedAt: null,
    });
    expect(record.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 3_600_000);
    expect(record.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 3_600_000);
  });

  it('mantiene el 202 y cierra el enlace si falla el envío', async () => {
    const account = await createAccount();
    mail.mockRejectedValueOnce(new Error('Proveedor caído'));
    const result = await forgot(account.email).expect(202);
    expect(result.body).toEqual((await forgot('missing@example.test').expect(202)).body);
    const token = await resetToken(account.email);
    await vi.waitFor(async () => {
      const record = await ctx.db.oneTimeToken.findUniqueOrThrow({
        where: { tokenHash: hashToken(token) },
      });
      expect(record.usedAt).not.toBeNull();
    });
    await reset(token).expect(410);
  });

  it('rechaza enlaces reemplazados y vencidos; una clave común deja vigente el enlace', async () => {
    const account = await createAccount();
    await forgot(account.email).expect(202);
    const first = await resetToken(account.email);
    await forgot(account.email).expect(202);
    const second = await resetToken(account.email, 1);
    await reset(first).expect(410);
    const weak = await reset(second, '1234567890').expect(400);
    expect(weak.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: [{ field: 'newPassword' }],
    });
    const where = { tokenHash: hashToken(second) };
    expect((await ctx.db.oneTimeToken.findUniqueOrThrow({ where })).usedAt).toBeNull();
    await ctx.db.oneTimeToken.update({ where, data: { expiresAt: new Date(0) } });
    await reset(second).expect(410);
  });

  it('consume el enlace una vez, revoca la renovación y conserva el vencimiento del JWT', async () => {
    const account = await createAccount();
    const first = await session(account);
    const other = await session(account);
    await forgot(account.email).expect(202);
    const token = await resetToken(account.email);
    const results = await Promise.all([reset(token), reset(token)]);
    expect(results.map((response) => response.status).sort()).toEqual([204, 410]);
    expect(
      await ctx.db.auditLog.count({
        where: { entityId: account.userId, action: 'AUTH_PASSWORD_RESET' },
      }),
    ).toBe(1);
    for (const previous of [first, other]) {
      await ctx.api().get('/tenants').set('Authorization', previous.authorization).expect(200);
      await refresh(previous.cookie).expect(401);
    }
    const { iat, exp } = new JwtService().decode<{ iat: number; exp: number }>(
      first.authorization.slice('Bearer '.length),
    );
    expect(exp - iat).toBe(900);
    const clock = vi.spyOn(Date, 'now').mockReturnValue(exp * 1000);
    try {
      await ctx.api().get('/tenants').set('Authorization', first.authorization).expect(401);
    } finally {
      clock.mockRestore();
    }
    await login(account).expect(401);
    const current = await session(account, newPassword);
    await refresh(first.cookie).expect(401);
    await ctx.api().get('/tenants').set('Authorization', current.authorization).expect(200);
  });
});

describe('Cambio autenticado de contraseña', () => {
  it('verifica la clave actual y conserva solo la familia desde la que se hizo el cambio', async () => {
    const account = await createAccount();
    const current = await session(account);
    const other = await session(account);
    const change = (currentPassword: string) =>
      ctx
        .api()
        .post('/auth/change-password')
        .set('Authorization', current.authorization)
        .send({ currentPassword, newPassword });
    const failed = await change('otra clave de prueba').expect(400);
    expect(failed.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: [{ field: 'currentPassword' }],
    });
    await change(account.password).expect(204);
    await ctx.api().get('/tenants').set('Authorization', other.authorization).expect(200);
    await refresh(other.cookie).expect(401);
    await ctx.api().get('/tenants').set('Authorization', current.authorization).expect(200);
    await refresh(current.cookie).expect(200);
    await login(account).expect(401);
    await login(account, newPassword).expect(200);
  });
});
