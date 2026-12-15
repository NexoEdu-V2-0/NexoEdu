import 'reflect-metadata';
import { randomInt, randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Role } from '@nexoedu/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { loadConfig } from '../src/config/env';
import { TokenService } from '../src/core/auth/token.service';
import { CorePrismaService } from '../src/core/prisma/core-prisma.service';
import { tenantSql } from '../src/tenant-platform/tenant-sql';

/**
 * Administradores de un colegio (HU-24) contra Postgres real: invitar,
 * desactivar, reactivar y reenviar. El correo sale por el adaptador `console`
 * y leemos el enlace de activación del log. Necesita DATABASE_URL y DIRECT_URL.
 */

const password = 'una-clave-larga-123';
let app: NestExpressApplication;
let db: CorePrismaService;
let superAdmin: string;
let neighborhoodId: number;
const createdTenants: string[] = [];
const mailLines: string[] = [];

const api = () => request(app.getHttpServer());
const uniqueEmail = () => `admin-${randomUUID().slice(0, 8)}@example.test`;
const randomDane = () => String(randomInt(100_000_000_000, 999_999_999_999));

/** Firma un access token real con el rol indicado. */
function bearer(role: Role, tenantId: string | null = null): string {
  const user = {
    id: randomUUID(),
    email: '',
    role,
    tenantId,
    tenantName: null,
    mustConsent: false,
  };
  return `Bearer ${app.get(TokenService).signAccessToken(user, randomUUID())}`;
}

/** Espera a que el provisioning termine. */
async function waitUntilSettled(tenantId: string) {
  for (let i = 0; i < 300; i++) {
    const tenant = await db.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    if (tenant.status !== 'PROVISIONING') return tenant;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('El provisioning no terminó a tiempo');
}

/** Crea un colegio con su primer admin y espera a que quede ACTIVE. */
async function createSchool() {
  const adminEmail = uniqueEmail();
  const response = await api()
    .post('/tenants')
    .set('Authorization', superAdmin)
    .send({ name: 'Colegio admins', daneCode: randomDane(), neighborhoodId, adminEmail })
    .expect(202);
  const id = response.body.id as string;
  createdTenants.push(id);
  await waitUntilSettled(id);
  const detail = await getDetail(id);
  return { id, adminEmail, firstAdminId: detail.body.admins[0].id as string };
}

const getDetail = (tenantId: string) =>
  api().get(`/tenants/${tenantId}`).set('Authorization', superAdmin).expect(200);

const addAdmin = (tenantId: string, email: string) =>
  api().post(`/tenants/${tenantId}/admins`).set('Authorization', superAdmin).send({ email });

const setStatus = (tenantId: string, userId: string, status: string) =>
  api()
    .patch(`/tenants/${tenantId}/admins/${userId}`)
    .set('Authorization', superAdmin)
    .send({ status });

const resend = (tenantId: string, userId: string) =>
  api()
    .post(`/tenants/${tenantId}/admins/${userId}/resend-invitation`)
    .set('Authorization', superAdmin);

/** Último token de activación que salió por correo para ese destinatario. */
function lastActivationToken(email: string): string {
  const lines = mailLines.filter((l) => l.includes('ADMIN_INVITATION') && l.includes(email));
  const token = /http:\/\/web\.test\/activate\/([A-Za-z0-9_-]{43})/.exec(lines.at(-1) ?? '')?.[1];
  if (!token) throw new Error(`No hay invitación para ${email}`);
  return token;
}

/** Activa la cuenta con el enlace del correo; devuelve la cookie de sesión. */
async function activate(email: string): Promise<string> {
  const response = await api()
    .post('/auth/activate')
    .send({ token: lastActivationToken(email), password })
    .expect(200);
  return (response.headers['set-cookie'] as unknown as string[])[0]!.split(';', 1)[0]!;
}

beforeAll(async () => {
  vi.stubEnv('JWT_ACCESS_SECRET', 'tenant-admins-e2e-test-secret-local-only-123');
  vi.stubEnv('WEB_BASE_URL', 'http://web.test');
  vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
    mailLines.push(String(message));
  });
  app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false });
  configureApp(app, loadConfig());
  await app.init();
  db = app.get(CorePrismaService);
  superAdmin = bearer(Role.SUPER_ADMIN);
  neighborhoodId = (await db.neighborhood.findFirstOrThrow({ where: { isActive: true } })).id;
}, 60_000);

afterAll(async () => {
  try {
    if (db) {
      for (const id of createdTenants) await waitUntilSettled(id).catch(() => undefined);
      const tenants = await db.tenant.findMany({ where: { id: { in: createdTenants } } });
      const memberships = await db.tenantMembership.findMany({
        where: { tenantId: { in: createdTenants } },
      });
      const userIds = memberships.map((m) => m.userId);
      await db.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
      await db.oneTimeToken.deleteMany({ where: { userId: { in: userIds } } });
      await db.tenantMembership.deleteMany({ where: { userId: { in: userIds } } });
      await db.user.deleteMany({ where: { id: { in: userIds } } });
      await db.tenantMigrationRun.deleteMany({ where: { tenantId: { in: createdTenants } } });
      await db.tenant.deleteMany({ where: { id: { in: createdTenants } } });
      for (const tenant of tenants) {
        await db.$executeRaw`DROP SCHEMA IF EXISTS ${tenantSql(tenant.schemaName)} CASCADE`;
      }
    }
  } finally {
    await app?.close();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  }
}, 60_000);

describe('POST /tenants/:id/admins', () => {
  it('un colegio puede tener varios admins y el detalle los lista', async () => {
    const school = await createSchool();
    const [one, two] = [uniqueEmail(), uniqueEmail().toUpperCase()];
    const first = await addAdmin(school.id, one).expect(201);
    const second = await addAdmin(school.id, `  ${two} `).expect(201);
    expect(first.body).toEqual({
      id: expect.any(String),
      email: one,
      status: 'PENDING_ACTIVATION',
    });
    expect(second.body.email).toBe(two.toLowerCase());

    const detail = await getDetail(school.id);
    expect(detail.body.admins).toHaveLength(3);
    expect(detail.body.admins.map((a: { id: string }) => a.id)).toEqual([
      school.firstAdminId,
      first.body.id,
      second.body.id,
    ]);

    // Salió la invitación y quedó auditada, sin el correo en la auditoría.
    expect(lastActivationToken(one)).toHaveLength(43);
    const audit = await db.auditLog.findMany({
      where: { tenantId: school.id, action: 'ADMIN_INVITED', entityId: first.body.id },
    });
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit)).not.toContain(one);
  }, 60_000);

  it('correo que ya tiene cuenta → 409 y no crea nada', async () => {
    const school = await createSchool();
    const other = await createSchool();
    const before = await db.user.count();
    const response = await addAdmin(school.id, other.adminEmail).expect(409);
    expect(response.body.code).toBe('CONFLICT');
    expect(await db.user.count()).toBe(before);
  }, 60_000);

  it('colegio inexistente → 404, colegio no ACTIVE → 409, cuerpo inválido → 400', async () => {
    await addAdmin(randomUUID(), uniqueEmail()).expect(404);

    const school = await createSchool();
    await db.tenant.update({ where: { id: school.id }, data: { status: 'ERROR' } });
    await addAdmin(school.id, uniqueEmail()).expect(409);
    await db.tenant.update({ where: { id: school.id }, data: { status: 'ACTIVE' } });

    await addAdmin(school.id, 'no-es-correo').expect(400);
    await api()
      .post(`/tenants/${school.id}/admins`)
      .set('Authorization', superAdmin)
      .send({ email: uniqueEmail(), role: 'SUPER_ADMIN' })
      .expect(400);
    await addAdmin('no-es-uuid', uniqueEmail()).expect(400);
  }, 60_000);
});

describe('PATCH /tenants/:id/admins/:userId', () => {
  it('un admin desactivado no puede entrar ni refrescar; reactivarlo lo deja entrar otra vez', async () => {
    const school = await createSchool();
    const email = uniqueEmail();
    const created = await addAdmin(school.id, email).expect(201);
    const userId = created.body.id as string;
    const cookie = await activate(email);
    await api().post('/auth/refresh').set('Cookie', cookie).expect(200);

    const off = await setStatus(school.id, userId, 'DISABLED').expect(200);
    expect(off.body).toEqual({ id: userId, email, status: 'DISABLED' });
    await api().post('/auth/login').send({ email, password }).expect(401);
    await api().post('/auth/refresh').set('Cookie', cookie).expect(401);

    const closed = await db.tenantMembership.findFirstOrThrow({
      where: { userId, tenantId: school.id },
    });
    expect(closed).toMatchObject({ status: 'DISABLED', endReason: 'DEACTIVATED' });
    expect(closed.endedAt).not.toBeNull();
    const detail = await getDetail(school.id);
    expect(detail.body.admins).toContainEqual({ id: userId, email, status: 'DISABLED' });

    // Pedir el mismo estado otra vez no cambia nada.
    await setStatus(school.id, userId, 'DISABLED').expect(200);
    expect(
      await db.auditLog.count({ where: { entityId: userId, action: 'ADMIN_DEACTIVATED' } }),
    ).toBe(1);

    const on = await setStatus(school.id, userId, 'ACTIVE').expect(200);
    expect(on.body.status).toBe('ACTIVE');
    await api().post('/auth/login').send({ email, password }).expect(200);
    // El historial se conserva: una membresía cerrada y una abierta; el detalle no repite al admin.
    expect(await db.tenantMembership.count({ where: { userId, tenantId: school.id } })).toBe(2);
    const again = await getDetail(school.id);
    expect(again.body.admins.filter((a: { id: string }) => a.id === userId)).toEqual([
      { id: userId, email, status: 'ACTIVE' },
    ]);

    // Desactivar y reactivar varias veces sigue mostrando una sola entrada.
    await setStatus(school.id, userId, 'DISABLED').expect(200);
    const third = await getDetail(school.id);
    expect(third.body.admins.filter((a: { id: string }) => a.id === userId)).toHaveLength(1);
  }, 60_000);

  it('desactivar a un admin que nunca activó cierra su enlace; reactivarlo lo deja pendiente', async () => {
    const school = await createSchool();
    const email = uniqueEmail();
    const created = await addAdmin(school.id, email).expect(201);
    const oldToken = lastActivationToken(email);

    await setStatus(school.id, created.body.id, 'DISABLED').expect(200);
    await api().get(`/auth/activation/${oldToken}`).expect(410);

    const on = await setStatus(school.id, created.body.id, 'ACTIVE').expect(200);
    expect(on.body.status).toBe('PENDING_ACTIVATION');
  }, 60_000);

  it('reactivar a quien ya administra otro colegio → 409', async () => {
    const school = await createSchool();
    const other = await createSchool();
    const created = await addAdmin(school.id, uniqueEmail()).expect(201);
    await setStatus(school.id, created.body.id, 'DISABLED').expect(200);
    // Se mueve al otro colegio directo en la base.
    await db.tenantMembership.create({
      data: { userId: created.body.id, tenantId: other.id, role: 'INSTITUTION_ADMIN' },
    });
    const response = await setStatus(school.id, created.body.id, 'ACTIVE').expect(409);
    expect(response.body.code).toBe('CONFLICT');
  }, 60_000);

  it('404 si el usuario no es admin de ese colegio (otro colegio o superadmin) y 400 si el estado es inválido', async () => {
    const school = await createSchool();
    const other = await createSchool();
    await setStatus(school.id, other.firstAdminId, 'DISABLED').expect(404);
    await setStatus(school.id, randomUUID(), 'DISABLED').expect(404);
    await setStatus(randomUUID(), school.firstAdminId, 'DISABLED').expect(404);

    const root = await db.user.create({
      data: { email: uniqueEmail(), status: 'ACTIVE', isSuperAdmin: true },
    });
    await db.tenantMembership.create({
      data: { userId: root.id, tenantId: school.id, role: 'INSTITUTION_ADMIN' },
    });
    await setStatus(school.id, root.id, 'DISABLED').expect(404);

    await setStatus(school.id, school.firstAdminId, 'PENDING_ACTIVATION').expect(400);
  }, 60_000);
});

describe('POST /tenants/:id/admins/:userId/resend-invitation', () => {
  it('el enlace anterior deja de servir y el nuevo funciona', async () => {
    const school = await createSchool();
    const email = uniqueEmail();
    const created = await addAdmin(school.id, email).expect(201);
    const oldToken = lastActivationToken(email);
    await api().get(`/auth/activation/${oldToken}`).expect(200);

    await resend(school.id, created.body.id).expect(204);
    const newToken = lastActivationToken(email);
    expect(newToken).not.toBe(oldToken);
    await api().get(`/auth/activation/${oldToken}`).expect(410);
    await api().get(`/auth/activation/${newToken}`).expect(200);
  }, 60_000);

  it('a un admin que ya activó → 410 y no sale otro correo', async () => {
    const school = await createSchool();
    const email = uniqueEmail();
    const created = await addAdmin(school.id, email).expect(201);
    await activate(email);
    const mails = mailLines.length;

    const response = await resend(school.id, created.body.id).expect(410);
    expect(response.body.code).toBe('TOKEN_EXPIRED_OR_USED');
    expect(mailLines).toHaveLength(mails);
  }, 60_000);

  it('404 si no es admin activo del colegio y 409 si el colegio no está ACTIVE', async () => {
    const school = await createSchool();
    const other = await createSchool();
    await resend(school.id, other.firstAdminId).expect(404);
    await resend(randomUUID(), school.firstAdminId).expect(404);

    const created = await addAdmin(school.id, uniqueEmail()).expect(201);
    await setStatus(school.id, created.body.id, 'DISABLED').expect(200);
    await resend(school.id, created.body.id).expect(404);

    await db.tenant.update({ where: { id: school.id }, data: { status: 'ERROR' } });
    await resend(school.id, school.firstAdminId).expect(409);
    await db.tenant.update({ where: { id: school.id }, data: { status: 'ACTIVE' } });
  }, 60_000);
});

describe('Permisos', () => {
  it('sin sesión → 401 y sin ser superadmin → 403 en los tres endpoints', async () => {
    const [tenantId, userId] = [randomUUID(), randomUUID()];
    await api().post(`/tenants/${tenantId}/admins`).send({ email: uniqueEmail() }).expect(401);

    for (const role of [Role.INSTITUTION_ADMIN, Role.STUDENT]) {
      const auth = bearer(role, randomUUID());
      await api()
        .post(`/tenants/${tenantId}/admins`)
        .set('Authorization', auth)
        .send({ email: uniqueEmail() })
        .expect(403);
      await api()
        .patch(`/tenants/${tenantId}/admins/${userId}`)
        .set('Authorization', auth)
        .send({ status: 'DISABLED' })
        .expect(403);
      await api()
        .post(`/tenants/${tenantId}/admins/${userId}/resend-invitation`)
        .set('Authorization', auth)
        .expect(403);
    }
  });
});
