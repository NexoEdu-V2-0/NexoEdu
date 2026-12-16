import { randomUUID } from 'node:crypto';
import { Role } from '@nexoedu/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TokenService } from '../src/core/auth/token.service';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';
import { cleanUp } from './helpers/db';
import {
  createSchoolWithAdmin,
  createSuperAdmin,
  loginAs,
  type TestAccount,
  type TestSchool,
} from './helpers/fixtures';

/**
 * Auditoría (HU-16) contra Postgres real: el trigger de solo-agregar, el
 * registro de un login fallido y `GET /audit-logs`.
 */

let ctx: TestApp;
let superAdmin: TestAccount;
let school: TestSchool;
let sa: string;
let schoolAdmin: string;

/** Access token firmado con el rol indicado, para probar el 403 sin crear cuentas. */
function studentBearer(): string {
  const user = {
    id: randomUUID(),
    email: '',
    role: Role.STUDENT,
    tenantId: school.id,
    tenantName: null,
    mustConsent: false,
  };
  return `Bearer ${ctx.app.get(TokenService).signAccessToken(user, randomUUID())}`;
}

beforeAll(async () => {
  ctx = await createTestApp();
  superAdmin = await createSuperAdmin(ctx);
  sa = await loginAs(ctx, superAdmin);
  school = await createSchoolWithAdmin(ctx, sa, 'Audit');
  schoolAdmin = await loginAs(ctx, school.admin);
}, 120_000);

afterAll(async () => {
  try {
    if (ctx) await cleanUp(ctx, [school?.id].filter(Boolean), [superAdmin?.userId]);
  } finally {
    await closeTestApp(ctx);
  }
}, 60_000);

describe('Auditoría de solo-agregar', () => {
  it('UPDATE y DELETE directos fallan aunque sea el dueño de la tabla', async () => {
    const row = await ctx.db.auditLog.findFirstOrThrow({ where: { tenantId: school.id } });
    await expect(
      ctx.db.$executeRaw`UPDATE public.audit_logs SET action = 'X' WHERE id = ${row.id}::uuid`,
    ).rejects.toThrow(/audit_logs solo admite INSERT/);
    await expect(
      ctx.db.$executeRaw`DELETE FROM public.audit_logs WHERE id = ${row.id}::uuid`,
    ).rejects.toThrow(/audit_logs solo admite INSERT/);
    expect(await ctx.db.auditLog.count({ where: { id: row.id } })).toBe(1);
  });

  it('TRUNCATE también falla', async () => {
    await expect(ctx.db.$executeRaw`TRUNCATE public.audit_logs`).rejects.toThrow(
      /audit_logs solo admite INSERT/,
    );
  });
});

describe('Login fallido', () => {
  it('con un correo existente guarda la cuenta, la IP y el correlationId', async () => {
    const response = await ctx
      .api()
      .post('/auth/login')
      .send({ email: superAdmin.email, password: 'contraseña-equivocada' })
      .expect(401);
    const log = await ctx.db.auditLog.findFirstOrThrow({
      where: { action: 'AUTH_LOGIN_FAILED', correlationId: response.body.correlationId },
    });
    expect(log.actorUserId).toBe(superAdmin.userId);
    expect(log.ip).not.toBeNull();
    expect(log.correlationId).not.toBeNull();
    // Ni el correo escrito ni la contraseña quedan en la fila.
    expect(JSON.stringify(log)).not.toContain('contraseña-equivocada');
    expect(JSON.stringify(log.metadata ?? {})).not.toContain(superAdmin.email);
  });

  it('con un correo desconocido deja actor_user_id en null', async () => {
    const response = await ctx
      .api()
      .post('/auth/login')
      .send({ email: `nadie-${randomUUID().slice(0, 8)}@example.test`, password: 'x'.repeat(12) })
      .expect(401);
    const log = await ctx.db.auditLog.findFirstOrThrow({
      where: { action: 'AUTH_LOGIN_FAILED', correlationId: response.body.correlationId },
    });
    expect(log.actorUserId).toBeNull();
    expect(log.ip).not.toBeNull();
  });
});

describe('GET /audit-logs', () => {
  it('el superadmin recibe una página con el correo del actor y el nombre del colegio', async () => {
    const response = await ctx
      .api()
      .get('/audit-logs')
      .set('Authorization', sa)
      .query({ tenantId: school.id, action: 'TENANT_CREATED' })
      .expect(200);
    expect(response.body).toMatchObject({ total: 1, page: 1, pageSize: 20 });
    expect(response.body.items[0]).toMatchObject({
      action: 'TENANT_CREATED',
      tenantId: school.id,
      tenantName: school.name,
      actorUserId: superAdmin.userId,
      actorEmail: superAdmin.email,
      accessMode: 'NORMAL',
    });
  });

  it('ordena de la más reciente a la más antigua y pagina', async () => {
    const response = await ctx
      .api()
      .get('/audit-logs')
      .set('Authorization', sa)
      .query({ pageSize: 2, page: 1 })
      .expect(200);
    const [first, second] = response.body.items as { createdAt: string }[];
    expect(response.body.items).toHaveLength(2);
    expect(first.createdAt >= second.createdAt).toBe(true);
    expect(response.body.total).toBeGreaterThan(2);
  });

  it('filtra por rango de fechas de Bogotá, con ambos extremos incluidos', async () => {
    const row = await ctx.db.auditLog.findFirstOrThrow({
      where: { tenantId: school.id, action: 'TENANT_CREATED' },
    });
    // Día de Bogotá en que se creó la fila (UTC-5 fijo).
    const day = new Date(row.createdAt.getTime() - 5 * 3600_000).toISOString().slice(0, 10);
    const query = { tenantId: school.id, action: 'TENANT_CREATED' };

    const same = await ctx
      .api()
      .get('/audit-logs')
      .set('Authorization', sa)
      .query({ ...query, from: day, to: day })
      .expect(200);
    expect(same.body.total).toBe(1);

    const nextDay = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000)
      .toISOString()
      .slice(0, 10);
    const after = await ctx
      .api()
      .get('/audit-logs')
      .set('Authorization', sa)
      .query({ ...query, from: nextDay })
      .expect(200);
    expect(after.body.total).toBe(0);

    const before = await ctx
      .api()
      .get('/audit-logs')
      .set('Authorization', sa)
      .query({ ...query, to: '2020-01-01' })
      .expect(200);
    expect(before.body.total).toBe(0);
  });

  it('from posterior a to responde 400 VALIDATION_FAILED', async () => {
    const response = await ctx
      .api()
      .get('/audit-logs')
      .set('Authorization', sa)
      .query({ from: '2026-12-10', to: '2026-12-01' })
      .expect(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('rechaza filtros mal formados con 400', async () => {
    for (const query of [{ from: '10/12/2026' }, { to: '2026-13-45' }, { action: 'NOPE' }]) {
      await ctx.api().get('/audit-logs').set('Authorization', sa).query(query).expect(400);
    }
  });

  it('el admin del colegio y el estudiante reciben 403, y sin token 401', async () => {
    await ctx.api().get('/audit-logs').set('Authorization', schoolAdmin).expect(403);
    await ctx.api().get('/audit-logs').set('Authorization', studentBearer()).expect(403);
    await ctx.api().get('/audit-logs').expect(401);
  });
});
