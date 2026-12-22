import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';
import { cleanUp } from './helpers/db';
import {
  createSchoolWithAdmin,
  createSuperAdmin,
  loginAs,
  type TestAccount,
  type TestSchool,
} from './helpers/fixtures';

let ctx: TestApp;
let superAdmin: TestAccount;
let sa: string;
let school: TestSchool;
let other: TestSchool;

const reason = 'Revisar una carga que reportó el colegio';
const open = (tenantId: string, body: object = { reason }, authorization = sa) =>
  ctx
    .api()
    .post(`/tenants/${tenantId}/contextual-access`)
    .set('Authorization', authorization)
    .send(body);
const openSessions = () =>
  ctx.db.tenantAccessSession.findMany({
    where: { superAdminId: superAdmin.userId, closedAt: null },
  });
const auditOf = (action: string) =>
  ctx.db.auditLog.findMany({ where: { actorUserId: superAdmin.userId, action } });

beforeAll(async () => {
  ctx = await createTestApp();
  superAdmin = await createSuperAdmin(ctx);
  sa = await loginAs(ctx, superAdmin);
  [school, other] = await Promise.all([
    createSchoolWithAdmin(ctx, sa, 'A'),
    createSchoolWithAdmin(ctx, sa, 'B'),
  ]);
}, 120_000);

afterAll(async () => {
  try {
    if (ctx)
      await cleanUp(
        ctx,
        [school?.id, other?.id].filter(Boolean),
        [superAdmin?.userId].filter(Boolean),
      );
  } finally {
    await closeTestApp(ctx);
  }
}, 60_000);

describe('Acceso contextual del superadmin (HU-21)', () => {
  it('abre una sesión de 30 minutos y la audita sin el motivo', async () => {
    const before = Date.now();
    const { body } = await open(school.id, { reason: `  ${reason}  ` }).expect(201);

    expect(body.tenantId).toBe(school.id);
    const minutes = (Date.parse(body.expiresAt as string) - before) / 60_000;
    expect(minutes).toBeGreaterThan(29);
    expect(minutes).toBeLessThan(31);
    expect(await openSessions()).toMatchObject([{ tenantId: school.id, reason }]);

    const [entry, ...rest] = await auditOf('CONTEXTUAL_ACCESS_OPENED');
    expect(rest).toEqual([]);
    expect(entry).toMatchObject({ tenantId: school.id, actorRole: 'SUPER_ADMIN' });
    expect(entry?.metadata).toEqual({ expiresAt: body.expiresAt });
  });

  it('abrir otra cierra la anterior y deja solo la nueva', async () => {
    await open(other.id).expect(201);
    expect(await openSessions()).toMatchObject([{ tenantId: other.id }]);
  });

  it('rechaza un motivo que no cumple y campos de más (400)', async () => {
    for (const body of [{ reason: '   corto     ' }, { reason: 'a'.repeat(301) }, {}]) {
      const response = await open(school.id, body).expect(400);
      expect(response.body.code).toBe('VALIDATION_FAILED');
    }
    await open(school.id, { reason, tenantId: other.id }).expect(400);
  });

  it('responde 404 si el colegio no existe y 409 si no está activo', async () => {
    await open(randomUUID()).expect(404);
    await ctx.db.tenant.update({ where: { id: school.id }, data: { status: 'INACTIVE' } });
    try {
      const response = await open(school.id).expect(409);
      expect(response.body.code).toBe('CONFLICT');
    } finally {
      await ctx.db.tenant.update({ where: { id: school.id }, data: { status: 'ACTIVE' } });
    }
  });

  it('el administrador de un colegio no puede abrir ni cerrar (403)', async () => {
    const admin = await loginAs(ctx, school.admin);
    await open(school.id, { reason }, admin).expect(403);
    await ctx.api().delete('/contextual-access').set('Authorization', admin).expect(403);
  });

  it('cierra la sesión y repetirlo también responde 204, con un solo registro', async () => {
    await open(school.id).expect(201);
    const close = () =>
      ctx
        .api()
        .delete('/contextual-access')
        .set('Authorization', sa)
        // El front manda la cabecera en todo: no puede impedir salir.
        .set('X-Tenant-Id', school.id);
    await close().expect(204);
    await close().expect(204);
    expect(await openSessions()).toEqual([]);
    expect(await auditOf('CONTEXTUAL_ACCESS_CLOSED')).toMatchObject([{ tenantId: school.id }]);
  });
});
