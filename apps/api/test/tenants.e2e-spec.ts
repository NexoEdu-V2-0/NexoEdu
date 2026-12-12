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
import { hashToken } from '../src/core/auth/one-time-token.service';
import { TokenService } from '../src/core/auth/token.service';
import { CorePrismaService } from '../src/core/prisma/core-prisma.service';
import { ProvisioningRepository } from '../src/tenant-platform/provisioning/provisioning.repository';
import { PROVISIONING_ERROR_MESSAGES } from '../src/tenant-platform/provisioning/provisioning.rules';
import { tenantSql } from '../src/tenant-platform/tenant-sql';

/**
 * Alta de colegios con provisioning (HU-22) contra Postgres real: crea el
 * schema de verdad, lo migra con el CLI de Prisma e "invita" al admin por el
 * adaptador de correo `console`. Necesita DATABASE_URL y DIRECT_URL.
 */

let app: NestExpressApplication;
let db: CorePrismaService;
let superAdmin: string;
let neighborhoodId: number;
const createdTenants: string[] = [];
const mailLines: string[] = [];

const api = () => request(app.getHttpServer());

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

/** DANE de 12 dígitos al azar, para no chocar con otras corridas. */
const randomDane = () => String(randomInt(100_000_000_000, 999_999_999_999));
const uniqueEmail = () => `admin-${randomUUID().slice(0, 8)}@example.test`;

/** POST /tenants como superadmin y guarda el id para limpiarlo al final. */
async function createSchool(body: Record<string, unknown>) {
  const response = await api().post('/tenants').set('Authorization', superAdmin).send(body);
  if (response.status === 202) createdTenants.push(response.body.id as string);
  return response;
}

/** Espera a que el provisioning termine (el endpoint responde antes). */
async function waitUntilSettled(tenantId: string) {
  for (let i = 0; i < 300; i++) {
    const tenant = await db.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    if (tenant.status !== 'PROVISIONING') return tenant;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('El provisioning no terminó a tiempo');
}

/** Tablas que existen en un schema. */
async function tablesOf(schemaName: string): Promise<string[]> {
  const rows = await db.$queryRaw<{ table_name: string }[]>`
    SELECT table_name FROM information_schema.tables WHERE table_schema = ${schemaName}`;
  return rows.map((row) => row.table_name);
}

beforeAll(async () => {
  vi.stubEnv('JWT_ACCESS_SECRET', 'tenants-e2e-test-secret-local-only-123');
  vi.stubEnv('WEB_BASE_URL', 'http://web.test');
  // El adaptador console escribe la invitación con Logger: la capturamos para leer el enlace.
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
      // Primero esperamos a que ningún provisioning siga corriendo.
      for (const id of createdTenants) await waitUntilSettled(id).catch(() => undefined);
      const tenants = await db.tenant.findMany({ where: { id: { in: createdTenants } } });
      const memberships = await db.tenantMembership.findMany({
        where: { tenantId: { in: createdTenants } },
      });
      const userIds = memberships.map((m) => m.userId);
      await db.oneTimeToken.deleteMany({ where: { userId: { in: userIds } } });
      await db.tenantMembership.deleteMany({ where: { tenantId: { in: createdTenants } } });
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

describe('POST /tenants: alta completa', () => {
  it('crea el colegio, su schema con tablas, el admin con su invitación y lo deja ACTIVE', async () => {
    const adminEmail = uniqueEmail();
    const daneCode = randomDane();
    const response = await createSchool({
      name: '  IED   Simón Bolívar ',
      daneCode,
      neighborhoodId,
      adminEmail: `  ${adminEmail.toUpperCase()} `,
    });

    expect(response.status).toBe(202);
    expect(response.body).toMatchObject({
      name: 'IED Simón Bolívar',
      daneCode,
      status: 'PROVISIONING',
      locality: { id: expect.any(Number), name: expect.any(String) },
    });
    // Nunca se le muestra al cliente el nombre del schema.
    expect(JSON.stringify(response.body)).not.toContain('tenant_');

    const tenant = await waitUntilSettled(response.body.id as string);
    expect(tenant).toMatchObject({ status: 'ACTIVE', provisioningError: null });
    expect(tenant.slug).toBe(`ied-simon-bolivar-${daneCode}`);
    expect(tenant.schemaName).toMatch(/^tenant_[0-9a-f]{12}$/);
    expect(tenant.schemaVersion).toMatch(/_tenant_init$/);
    expect(await tablesOf(tenant.schemaName)).toEqual(
      expect.arrayContaining(['students', '_prisma_migrations']),
    );

    // Admin con el correo normalizado, sin contraseña y pendiente de activar.
    const membership = await db.tenantMembership.findFirstOrThrow({
      where: { tenantId: tenant.id },
      include: { user: true },
    });
    expect(membership.role).toBe('INSTITUTION_ADMIN');
    expect(membership.user).toMatchObject({
      email: adminEmail,
      status: 'PENDING_ACTIVATION',
      passwordHash: null,
      isSuperAdmin: false,
    });

    // El enlace del correo trae el token en claro y la base solo su hash.
    const line = mailLines.find((l) => l.includes('ADMIN_INVITATION') && l.includes(adminEmail));
    const token = /http:\/\/web\.test\/activate\/([A-Za-z0-9_-]{43})/.exec(line ?? '')?.[1];
    expect(token).toBeDefined();
    const tokens = await db.oneTimeToken.findMany({ where: { userId: membership.userId } });
    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toMatchObject({
      purpose: 'ACTIVATION',
      usedAt: null,
      tokenHash: hashToken(token!),
    });
    const hours = (tokens[0]!.expiresAt.getTime() - tokens[0]!.createdAt.getTime()) / 3_600_000;
    expect(Math.round(hours)).toBe(72);

    const audit = await db.auditLog.findMany({ where: { tenantId: tenant.id } });
    expect(audit.map((a) => a.action).sort()).toEqual(['ADMIN_INVITED', 'TENANT_CREATED']);
    // Ni el correo ni el token quedan en la auditoría.
    expect(JSON.stringify(audit)).not.toContain(adminEmail);
    expect(JSON.stringify(audit)).not.toContain(token);
  }, 60_000);
});

describe('POST /tenants/:id/retry-provisioning', () => {
  /**
   * Colegio en PROVISIONING con un schema "roto": ya tiene una tabla students
   * distinta, así que la migración tenant choca. Imita un fallo real a mitad.
   */
  async function brokenSchool() {
    const response = await createSchool({
      name: 'Colegio roto',
      daneCode: randomDane(),
      neighborhoodId,
      adminEmail: uniqueEmail(),
    });
    const ready = await waitUntilSettled(response.body.id as string);
    const schema = tenantSql(ready.schemaName);
    // Lo devolvemos a como estaba antes de migrar, pero con una tabla que estorba.
    await db.$executeRaw`DROP SCHEMA ${schema} CASCADE`;
    await db.$executeRaw`CREATE SCHEMA ${schema}`;
    await db.$executeRaw`CREATE TABLE ${schema}.students (stray int)`;
    await db.tenant.update({
      where: { id: ready.id },
      data: { status: 'ERROR', schemaVersion: null },
    });
    return ready;
  }

  it('si la migración falla queda en ERROR con un mensaje sin detalles internos, y el reintento lo arregla sin duplicar', async () => {
    const school = await brokenSchool();
    const tokensBefore = await db.oneTimeToken.count({
      where: { user: { memberships: { some: { tenantId: school.id } } } },
    });

    await api()
      .post(`/tenants/${school.id}/retry-provisioning`)
      .set('Authorization', superAdmin)
      .expect(202);
    const failed = await waitUntilSettled(school.id);
    expect(failed.status).toBe('ERROR');
    expect(failed.provisioningError).toBe(PROVISIONING_ERROR_MESSAGES.MIGRATE);

    // Se quita lo que estorbaba y se reintenta.
    await db.$executeRaw`DROP TABLE ${tenantSql(school.schemaName)}.students`;
    const retry = await api()
      .post(`/tenants/${school.id}/retry-provisioning`)
      .set('Authorization', superAdmin)
      .expect(202);
    expect(retry.body.status).toBe('PROVISIONING');
    const fixed = await waitUntilSettled(school.id);
    expect(fixed).toMatchObject({ status: 'ACTIVE', provisioningError: null });
    expect(await tablesOf(school.schemaName)).toContain('students');

    // Sin duplicados: un admin, una membresía y no se mandó otra invitación.
    expect(await db.tenantMembership.count({ where: { tenantId: school.id } })).toBe(1);
    const tokensAfter = await db.oneTimeToken.count({
      where: { user: { memberships: { some: { tenantId: school.id } } } },
    });
    expect(tokensAfter).toBe(tokensBefore);
    expect(
      await db.auditLog.count({ where: { tenantId: school.id, action: 'ADMIN_INVITED' } }),
    ).toBe(1);
  }, 120_000);

  it('un colegio ACTIVE no se reintenta (409)', async () => {
    const response = await createSchool({
      name: 'Colegio listo',
      daneCode: randomDane(),
      neighborhoodId,
      adminEmail: uniqueEmail(),
    });
    await waitUntilSettled(response.body.id as string);
    const retry = await api()
      .post(`/tenants/${response.body.id as string}/retry-provisioning`)
      .set('Authorization', superAdmin)
      .expect(409);
    expect(retry.body).toMatchObject({ code: 'CONFLICT', correlationId: expect.any(String) });
  }, 60_000);

  it('id inexistente → 404 e id que no es UUID → 400', async () => {
    await api()
      .post(`/tenants/${randomUUID()}/retry-provisioning`)
      .set('Authorization', superAdmin)
      .expect(404);
    await api()
      .post(`/tenants/1' OR '1'='1/retry-provisioning`)
      .set('Authorization', superAdmin)
      .expect(400);
  });
});

describe('Nombre de schema inválido', () => {
  it('la base rechaza guardar un colegio con un schema que no cumple la regex', async () => {
    await expect(
      db.tenant.create({
        data: {
          name: 'Malicioso',
          daneCode: randomDane(),
          slug: `malicioso-${randomUUID()}`,
          schemaName: 'public; DROP SCHEMA public',
          neighborhoodId,
        },
      }),
    ).rejects.toThrow();
  });

  it('el provisioning se detiene antes de tocar la base', async () => {
    const repository = app.get(ProvisioningRepository);
    for (const name of ['public', 'tenant_ABCDEF123456', 'tenant_000"; DROP', '']) {
      await expect(repository.createSchema(name)).rejects.toThrow();
    }
    const schemas = await db.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM information_schema.schemata
      WHERE schema_name LIKE 'tenant_ABC%' OR schema_name LIKE 'tenant_000"%'`;
    expect(Number(schemas[0]?.n)).toBe(0);
  });
});

describe('Validaciones y conflictos', () => {
  it('DANE duplicado → 409 y no se crea un segundo colegio ni otro usuario', async () => {
    const daneCode = randomDane();
    await createSchool({
      name: 'Primero',
      daneCode,
      neighborhoodId,
      adminEmail: uniqueEmail(),
    }).then((r) => expect(r.status).toBe(202));
    const secondEmail = uniqueEmail();
    const duplicate = await createSchool({
      name: 'Segundo',
      daneCode,
      neighborhoodId,
      adminEmail: secondEmail,
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toMatchObject({
      code: 'CONFLICT',
      message: 'Ya hay un colegio registrado con ese código DANE.',
    });
    expect(await db.tenant.count({ where: { daneCode } })).toBe(1);
    expect(await db.user.count({ where: { email: secondEmail } })).toBe(0);
  }, 60_000);

  it('dos altas simultáneas con el mismo DANE: solo una pasa', async () => {
    const daneCode = randomDane();
    const results = await Promise.all(
      [1, 2, 3].map(() =>
        createSchool({ name: 'Carrera', daneCode, neighborhoodId, adminEmail: uniqueEmail() }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([202, 409, 409]);
    expect(await db.tenant.count({ where: { daneCode } })).toBe(1);
  }, 60_000);

  it('el correo de una cuenta existente no puede ser admin de otro colegio (409)', async () => {
    const adminEmail = uniqueEmail();
    await createSchool({ name: 'Uno', daneCode: randomDane(), neighborhoodId, adminEmail });
    const second = await createSchool({
      name: 'Dos',
      daneCode: randomDane(),
      neighborhoodId,
      adminEmail: adminEmail.toUpperCase(),
    });
    expect(second.status).toBe(409);
  }, 60_000);

  it.each([
    ['DANE con 11 dígitos', { daneCode: '12345678901' }],
    ['DANE con letras', { daneCode: '12345678901a' }],
    ['DANE como número', { daneCode: 108001000001 }],
    ['correo inválido', { adminEmail: 'no-es-correo' }],
    ['nombre vacío', { name: '   ' }],
    ['nombre muy largo', { name: 'x'.repeat(151) }],
    ['barrio que no es entero', { neighborhoodId: '1' }],
    ['barrio negativo', { neighborhoodId: -1 }],
  ])('%s → 400 VALIDATION_FAILED', async (_case, override) => {
    const response = await createSchool({
      name: 'Colegio válido',
      daneCode: randomDane(),
      neighborhoodId,
      adminEmail: uniqueEmail(),
      ...override,
    });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
  });

  it('barrio que no existe en el catálogo → 400', async () => {
    const response = await createSchool({
      name: 'Colegio sin barrio',
      daneCode: randomDane(),
      neighborhoodId: 32_000,
      adminEmail: uniqueEmail(),
    });
    expect(response.status).toBe(400);
  });

  it('el cliente no puede elegir el schema, el estado ni el slug (campos extra → 400)', async () => {
    const response = await createSchool({
      name: 'Colegio curioso',
      daneCode: randomDane(),
      neighborhoodId,
      adminEmail: uniqueEmail(),
      schemaName: 'public',
      status: 'ACTIVE',
      slug: 'x',
    });
    expect(response.status).toBe(400);
  });

  it('un nombre con SQL o HTML se guarda como texto y no rompe nada', async () => {
    const name = `Robert'); DROP TABLE tenants;-- <script>`;
    const response = await createSchool({
      name,
      daneCode: randomDane(),
      neighborhoodId,
      adminEmail: uniqueEmail(),
    });
    expect(response.status).toBe(202);
    const tenant = await waitUntilSettled(response.body.id as string);
    expect(tenant.name).toBe(name);
    expect(tenant.status).toBe('ACTIVE');
    expect(tenant.slug).toMatch(/^[a-z0-9-]+$/);
  }, 60_000);
});

describe('Permisos', () => {
  const body = () => ({
    name: 'Colegio',
    daneCode: randomDane(),
    neighborhoodId,
    adminEmail: uniqueEmail(),
  });

  it('sin sesión → 401', async () => {
    await api().post('/tenants').send(body()).expect(401);
    await api().post(`/tenants/${randomUUID()}/retry-provisioning`).expect(401);
  });

  it('admin de colegio o estudiante → 403, aunque mande un token con otro colegio', async () => {
    for (const role of [Role.INSTITUTION_ADMIN, Role.STUDENT]) {
      await api()
        .post('/tenants')
        .set('Authorization', bearer(role, randomUUID()))
        .send(body())
        .expect(403);
      await api()
        .post(`/tenants/${randomUUID()}/retry-provisioning`)
        .set('Authorization', bearer(role, randomUUID()))
        .expect(403);
    }
  });

  it('un token falsificado → 401', async () => {
    const [header, payload] = superAdmin.replace('Bearer ', '').split('.');
    await api()
      .post('/tenants')
      .set('Authorization', `Bearer ${header}.${payload}.firma-falsa`)
      .send(body())
      .expect(401);
  });
});
