import 'reflect-metadata';
import { randomBytes, randomInt } from 'node:crypto';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@nexoedu/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { loadConfig, loadMigrationConfig } from '../src/config/env';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../src/common/decorators/current-user.decorator';
import { Roles } from '../src/common/decorators/roles.decorator';
import { PasswordHasher } from '../src/core/auth/password-hasher';
import { CorePrismaService } from '../src/core/prisma/core-prisma.service';
import { runPrismaDeploy } from '../src/tenant-platform/migrations/tenant-migrator';
import { withSchema } from '../src/tenant-platform/migrations/tenant-migration.rules';
import { TenantPrismaFactory } from '../src/tenant-platform/tenant-prisma.factory';
import { cleanUp } from './helpers/db';
import { createStudent } from './helpers/fixtures';

const suffix = randomBytes(6).toString('hex');
const adminEmail = `admin-${suffix}@example.test`;
const schoolEmail = `student-${suffix}@example.test`;
const password = 'password-for-auth-tests';
const secret = 'secret-for-isolated-auth-e2e-tests';
let app: NestExpressApplication;
let db: CorePrismaService;
let adminId: string;
let schoolUserId: string;
let schoolId: string;
const api = () => request(app.getHttpServer());
const fixture = () => ({ app, db, api, tenants: app.get(TenantPrismaFactory) });
const login = (email = adminEmail, candidate = password) =>
  api().post('/auth/login').send({ email, password: candidate });
const refresh = (value: string) => api().post('/auth/refresh').set('Cookie', value);
const cookies = (headers: Record<string, unknown>) => {
  const header = headers['set-cookie'];
  if (!Array.isArray(header) || typeof header[0] !== 'string') {
    throw new Error('Falta la cookie de renovación.');
  }
  return { header: header[0], value: header[0].split(';', 1)[0] };
};

@Controller('test/roles')
@Roles(Role.SUPER_ADMIN)
class RolesTestController {
  @Get('admin')
  admin(@CurrentUser() user: AuthenticatedUser): AuthenticatedUser {
    return user;
  }

  @Get('student')
  @Roles(Role.STUDENT)
  student(@CurrentUser() user: AuthenticatedUser): AuthenticatedUser {
    return user;
  }
}

// Las rutas con permisos de prueba solo existen en esta suite.
@Module({ imports: [AppModule], controllers: [RolesTestController] })
class AuthTestModule {}

beforeAll(async () => {
  vi.stubEnv('JWT_ACCESS_SECRET', secret);
  vi.stubEnv('JWT_ISSUER', 'nexoedu-api');
  vi.stubEnv('JWT_AUDIENCE', 'nexoedu-web');
  vi.stubEnv('COOKIE_SECURE', 'true');
  // La suite hace muchos logins con el mismo correo; el límite de 5/min tiene su propia prueba en app.setup.spec.ts.
  vi.stubEnv('THROTTLE_LOGIN_PER_MINUTE', '1000');

  app = await NestFactory.create<NestExpressApplication>(AuthTestModule, { logger: false });
  // Mismas protecciones que en producción: pipe de validación y filtro de errores globales.
  configureApp(app, loadConfig());
  await app.init();
  db = app.get(CorePrismaService);
  const passwordHash = await new PasswordHasher().hash(password);
  const [admin, student] = await Promise.all([
    db.user.create({
      data: { email: adminEmail, passwordHash, isSuperAdmin: true, status: 'ACTIVE' },
    }),
    db.user.create({ data: { email: schoolEmail, passwordHash, status: 'ACTIVE' } }),
  ]);
  adminId = admin.id;
  schoolUserId = student.id;
  const neighborhood = await db.neighborhood.findFirstOrThrow();
  const school = await db.tenant.create({
    data: {
      name: 'Colegio de prueba',
      daneCode: String(randomInt(1_000_000_000_000)).padStart(12, '0'),
      slug: suffix,
      schemaName: `tenant_${suffix}`,
      neighborhoodId: neighborhood.id,
      status: 'ACTIVE',
    },
  });
  schoolId = school.id;
  await runPrismaDeploy(withSchema(loadMigrationConfig().directUrl, school.schemaName));
  const id = await createStudent(fixture(), {
    ...school,
    admin: { userId: adminId, email: adminEmail, password },
  });
  await fixture()
    .tenants.forSchema(school.schemaName)
    .student.update({
      where: { id },
      data: {
        userId: schoolUserId,
        email: schoolEmail,
        birthDate: new Date('1995-05-10'),
        firstNames: 'Valentina Sofía',
        lastNames: 'Rojas Pérez',
      },
    });
  await db.tenantMembership.create({
    data: { userId: schoolUserId, tenantId: schoolId, role: 'STUDENT' },
  });
});

afterAll(async () => {
  try {
    if (db)
      await cleanUp(fixture(), [schoolId].filter(Boolean), [adminId, schoolUserId].filter(Boolean));
  } finally {
    await app?.close();
    vi.unstubAllEnvs();
  }
});

describe('Sesión de Core', () => {
  it('normaliza el correo y devuelve un JWT, una cookie segura y la identidad', async () => {
    const result = await login(` ${adminEmail.toUpperCase()} `).expect(200);
    expect(result.body).toMatchObject({
      expiresIn: 900,
      // El superadmin no tiene nombre guardado: la web muestra su correo.
      user: { role: 'SUPER_ADMIN', tenantId: null, mustConsent: false, displayName: null },
    });
    const { header, value } = cookies(result.headers);
    expect(header).toMatch(/^nx_refresh=[\w-]{43};/);
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', 'Max-Age=']) {
      expect(header).toContain(flag);
    }
    const stored = await db.refreshToken.findFirstOrThrow({
      where: { userId: adminId },
      orderBy: { createdAt: 'desc' },
    });
    expect(stored.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(stored.tokenHash).not.toBe(value.slice('nx_refresh='.length));
    await api()
      .get('/me')
      .set('Authorization', `Bearer ${result.body.accessToken}`)
      .expect(200, result.body.user);
    await api().get('/me').expect(401);
    const admin = await db.user.findUniqueOrThrow({ where: { id: adminId } });
    expect(admin.passwordHash).toMatch(/^\$argon2id\$/);
    const audit = await db.auditLog.findFirstOrThrow({
      where: { actorUserId: adminId, action: 'AUTH_LOGIN' },
      orderBy: { createdAt: 'desc' },
    });
    expect(audit).toMatchObject({ actorRole: 'SUPER_ADMIN', tenantId: null });
    expect(audit.metadata).toBeNull();
  });

  it('responde igual cuando falla la contraseña, falta la cuenta o está inactiva', async () => {
    const badPassword = await login(adminEmail, 'password-incorrecto').expect(401);
    const unknownAccount = await login(`unknown-${suffix}@example.test`).expect(401);
    await db.user.update({ where: { id: schoolUserId }, data: { status: 'DISABLED' } });
    const inactive = await login(schoolEmail).expect(401);
    await db.user.update({ where: { id: schoolUserId }, data: { status: 'ACTIVE' } });
    const expected = {
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'Correo o contraseña incorrectos.',
    };
    for (const result of [badPassword, unknownAccount, inactive]) {
      expect(result.body).toEqual({ ...expected, correlationId: expect.any(String) });
    }
    // El intento fallido queda auditado con la cuenta (el correo existe) y sin la contraseña.
    const failed = await db.auditLog.findFirstOrThrow({
      where: { action: 'AUTH_LOGIN_FAILED', correlationId: badPassword.body.correlationId },
    });
    expect(failed.actorUserId).toBe(adminId);
    expect(JSON.stringify(failed)).not.toContain('password-incorrecto');
    await api()
      .post('/auth/login')
      .send({ email: adminEmail, password, tenantId: schoolId })
      .expect(400);
  });

  it('resuelve el colegio de la membresía vigente y rechaza colegios o membresías inactivas', async () => {
    const result = await login(schoolEmail)
      .set('X-Tenant-Id', '00000000-0000-4000-8000-000000000000')
      .expect(200);
    expect(result.body.user).toMatchObject({
      role: 'STUDENT',
      tenantId: schoolId,
      mustConsent: true,
      displayName: 'Valentina Rojas',
    });
    // GET /me y la renovación devuelven el mismo nombre.
    await api()
      .get('/me')
      .set('Authorization', `Bearer ${result.body.accessToken}`)
      .expect(200)
      .expect(({ body }) => expect(body.displayName).toBe('Valentina Rojas'));
    const renewed = await refresh(cookies(result.headers).value).expect(200);
    expect(renewed.body.user.displayName).toBe('Valentina Rojas');
    await db.tenant.update({ where: { id: schoolId }, data: { status: 'INACTIVE' } });
    await login(schoolEmail).expect(401);
    await refresh(cookies(result.headers).value).expect(401);
    await db.tenant.update({ where: { id: schoolId }, data: { status: 'ACTIVE' } });
    await db.tenantMembership.updateMany({
      where: { userId: schoolUserId },
      data: { status: 'DISABLED' },
    });
    await login(schoolEmail).expect(401);
    await db.tenantMembership.updateMany({
      where: { userId: schoolUserId },
      data: { status: 'ACTIVE' },
    });
  });

  it('enlaza el reemplazo y revoca todas las familias al reusar el token viejo', async () => {
    const first = await login().expect(200);
    const other = await login().expect(200);
    const oldCookie = cookies(first.headers).value;
    const renewed = await refresh(oldCookie).expect(200);
    const nextCookie = cookies(renewed.headers).value;
    expect(nextCookie).not.toBe(oldCookie);

    const jwt = new JwtService();
    const { sid } = jwt.decode<{ sid: string }>(first.body.accessToken);
    const records = await db.refreshToken.findMany({ where: { sessionId: sid } });
    expect(records).toHaveLength(2);
    const previous = records.find((record) => record.revokedAt);
    const next = records.find((record) => !record.revokedAt);
    expect(previous?.replacedById).toBe(next?.id);

    const reused = await refresh(oldCookie).expect(401);
    const audit = await db.auditLog.findFirstOrThrow({
      where: { action: 'AUTH_REFRESH_REUSE', correlationId: reused.headers['x-correlation-id'] },
    });
    expect(audit).toMatchObject({
      actorUserId: adminId,
      actorRole: Role.SUPER_ADMIN,
      metadata: null,
    });
    expect(await db.refreshToken.count({ where: { userId: adminId, revokedAt: null } })).toBe(0);
    await refresh(nextCookie).expect(401);
    await refresh(cookies(other.headers).value).expect(401);
  });

  it('permite una sola rotación simultánea y revoca la familia por reuso', async () => {
    const first = await login().expect(200);
    const cookie = cookies(first.headers).value;
    const responses = await Promise.all([refresh(cookie), refresh(cookie)]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 401]);
    expect(await db.refreshToken.count({ where: { userId: adminId, revokedAt: null } })).toBe(0);
  });

  it('rechaza JWT con audiencia, emisor, algoritmo o vencimiento incorrectos', async () => {
    const result = await login().expect(200);
    const jwt = new JwtService({ secret });
    const { sub, sid, role, tid } = jwt.decode<{
      sub: string;
      sid: string;
      role: string;
      tid: string | null;
    }>(result.body.accessToken);
    for (const options of [
      { audience: 'otra-app' },
      { issuer: 'otro-emisor' },
      { algorithm: 'HS384' as const },
      { expiresIn: -1 },
      { secret: 'different-secret-used-only-in-this-test' },
    ]) {
      const token = jwt.sign(
        { sub, sid, role, tid },
        { audience: 'nexoedu-web', issuer: 'nexoedu-api', expiresIn: 900, ...options },
      );
      await api().get('/me').set('Authorization', `Bearer ${token}`).expect(401);
    }
  });

  it('cierra solo la familia autenticada y borra su cookie', async () => {
    const result = await login().expect(200);
    const other = await login().expect(200);
    const authorization = `Bearer ${result.body.accessToken}`;
    await api().post('/auth/logout').expect(401);
    const closed = await api().post('/auth/logout').set('Authorization', authorization).expect(204);
    const audit = await db.auditLog.findFirstOrThrow({
      where: { action: 'AUTH_LOGOUT', correlationId: closed.headers['x-correlation-id'] },
    });
    expect(audit).toMatchObject({
      actorUserId: adminId,
      actorRole: Role.SUPER_ADMIN,
      metadata: null,
    });
    expect(cookies(closed.headers).header).toContain('Expires=Thu, 01 Jan 1970');
    await api().get('/me').set('Authorization', authorization).expect(401);
    await refresh(cookies(other.headers).value).expect(200);
    await refresh(cookies(result.headers).value).expect(401);
  });
});

describe('Guards globales', () => {
  it('mantiene públicos salud y catálogos y exige sesión por defecto', async () => {
    await api().get('/health').expect(200);
    await api().get('/catalogs').expect(200);
    const result = await api().get('/me').expect(401);
    expect(result.body).toMatchObject({
      code: 'UNAUTHORIZED',
      correlationId: result.headers['x-correlation-id'],
    });
    await api().get('/test/roles/admin').expect(401);
  });

  it('deniega una ruta de superadmin a estudiantes y les permite la ruta de su rol', async () => {
    const session = await login(schoolEmail).expect(200);
    const authorization = `Bearer ${session.body.accessToken}`;
    const denied = await api()
      .get('/test/roles/admin')
      .set('Authorization', authorization)
      .expect(403);
    expect(denied.body).toMatchObject({
      code: 'FORBIDDEN',
      correlationId: denied.headers['x-correlation-id'],
    });
    const blocked = await api()
      .get('/test/roles/student')
      .set('Authorization', authorization)
      .expect(403);
    expect(blocked.body.code).toBe('CONSENT_REQUIRED');
    await api()
      .post('/consents')
      .set('Authorization', authorization)
      .send({ givenBy: 'STUDENT' })
      .expect(201);
    const allowed = await api()
      .get('/test/roles/student')
      .set('Authorization', authorization)
      .expect(200);
    expect(allowed.body).toMatchObject({
      id: schoolUserId,
      role: Role.STUDENT,
      tenantId: schoolId,
    });
  });

  it('carga la identidad de superadmin para una ruta restringida a ese rol', async () => {
    const session = await login().expect(200);
    const result = await api()
      .get('/test/roles/admin')
      .set('Authorization', `Bearer ${session.body.accessToken}`)
      .expect(200);
    const { sid } = new JwtService().decode<{ sid: string }>(session.body.accessToken);
    expect(result.body).toEqual({
      id: adminId,
      role: Role.SUPER_ADMIN,
      tenantId: null,
      sessionId: sid,
    });
  });

  it.todo('S2 · un estudiante que consulta el registro de otro recibe 404');
});
