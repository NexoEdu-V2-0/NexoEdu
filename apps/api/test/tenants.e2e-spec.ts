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
import { latestTenantMigration } from '../src/tenant-platform/migrations/tenant-migrator';
import { ProvisioningRepository } from '../src/tenant-platform/provisioning/provisioning.repository';
import { PROVISIONING_ERROR_MESSAGES } from '../src/tenant-platform/provisioning/provisioning.rules';
import { latestTenantMigration } from '../src/tenant-platform/migrations/tenant-migrator';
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
    expect(tenant.schemaVersion).toBe(latestTenantMigration());
    expect(await tablesOf(tenant.schemaName)).toEqual(
      expect.arrayContaining([
        'students',
        'consent_policies',
        'consent_records',
        '_prisma_migrations',
      ]),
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

describe('GET /tenants y GET /tenants/:id (HU-23)', () => {
  // Marca única de esta corrida: la base puede tener colegios de otras suites,
  // así que todas las búsquedas filtran por ella.
  const tag = randomUUID().slice(0, 8);
  const rows: { id: string; daneCode: string; localityId: number }[] = [];

  /** Lista como superadmin con los filtros indicados. */
  const list = (query: Record<string, string | number>) =>
    api().get('/tenants').set('Authorization', superAdmin).query(query);

  beforeAll(async () => {
    // Dos barrios de localidades distintas, para probar el filtro por localidad.
    const first = await db.neighborhood.findFirstOrThrow({ where: { isActive: true } });
    const second = await db.neighborhood.findFirstOrThrow({
      where: { isActive: true, localityId: { not: first.localityId } },
    });
    // Se insertan directo en public (sin schema): la lista solo lee public, y
    // así el detalle de un colegio no ACTIVE prueba que no se toca su schema.
    const seeds = [
      { name: `Lista ${tag} Alfa`, status: 'ACTIVE', neighborhood: first },
      { name: `Lista ${tag} Beta`, status: 'ERROR', neighborhood: second },
      { name: `Lista ${tag} Gamma`, status: 'INACTIVE', neighborhood: first },
    ] as const;
    for (const seed of seeds) {
      const suffix = randomUUID().replace(/-/g, '').slice(0, 12);
      const tenant = await db.tenant.create({
        data: {
          name: seed.name,
          daneCode: randomDane(),
          slug: `lista-${suffix}`,
          schemaName: `tenant_${suffix}`,
          neighborhoodId: seed.neighborhood.id,
          status: seed.status,
          provisioningError: seed.status === 'ERROR' ? 'No se pudo crear el schema.' : null,
        },
      });
      createdTenants.push(tenant.id);
      rows.push({
        id: tenant.id,
        daneCode: tenant.daneCode,
        localityId: seed.neighborhood.localityId,
      });
    }
  });

  it('pagina en el servidor, ordena por nombre y devuelve el total', async () => {
    const first = await list({ search: tag, pageSize: 2 }).expect(200);
    expect(first.body).toMatchObject({ total: 3, page: 1, pageSize: 2 });
    expect(first.body.items.map((t: { name: string }) => t.name)).toEqual([
      `Lista ${tag} Alfa`,
      `Lista ${tag} Beta`,
    ]);
    expect(first.body.items[0]).toEqual({
      id: rows[0]?.id,
      name: `Lista ${tag} Alfa`,
      daneCode: rows[0]?.daneCode,
      status: 'ACTIVE',
      locality: { id: rows[0]?.localityId, name: expect.any(String) },
      createdAt: expect.any(String),
      logoUrl: null,
    });

    const second = await list({ search: tag, pageSize: 2, page: 2 }).expect(200);
    expect(second.body.items.map((t: { name: string }) => t.name)).toEqual([`Lista ${tag} Gamma`]);
  });

  it('ordena con "-campo" y busca también por el inicio del DANE', async () => {
    const desc = await list({ search: tag, sort: '-name' }).expect(200);
    expect(desc.body.items[0].name).toBe(`Lista ${tag} Gamma`);

    const byDane = await list({ search: rows[1]?.daneCode ?? '' }).expect(200);
    expect(byDane.body.items.map((t: { id: string }) => t.id)).toEqual([rows[1]?.id]);
  });

  it('filtra por estado y por localidad', async () => {
    const errors = await list({ search: tag, status: 'ERROR' }).expect(200);
    expect(errors.body.items.map((t: { id: string }) => t.id)).toEqual([rows[1]?.id]);

    const byLocality = await list({ search: tag, localityId: rows[0]?.localityId ?? 0 }).expect(
      200,
    );
    expect(byLocality.body.items.map((t: { id: string }) => t.id)).toEqual([
      rows[0]?.id,
      rows[2]?.id,
    ]);
  });

  it('trae la URL firmada del logo y null en los colegios sin logo (HU-86)', async () => {
    const id = rows[0]?.id ?? '';
    const logoKey = `logos/${id}/${randomUUID()}.webp`;
    await db.tenant.update({ where: { id }, data: { logoKey } });

    const response = await list({ search: tag, sort: 'name' }).expect(200);
    const [withLogo, ...others] = response.body.items as { logoUrl: string | null }[];
    // Solo aparece la clave dentro de la URL firmada, nunca como campo aparte.
    expect(withLogo?.logoUrl).toContain(logoKey);
    expect(withLogo?.logoUrl).not.toBe(logoKey);
    expect(withLogo).not.toHaveProperty('logoKey');
    expect(others.map((t) => t.logoUrl)).toEqual([null, null]);
  });

  it('rechaza filtros inválidos o desconocidos (400)', async () => {
    await list({ pageSize: 101 }).expect(400);
    await list({ page: 0 }).expect(400);
    await list({ sort: 'schemaName' }).expect(400);
    await list({ status: 'BORRADO' }).expect(400);
    await list({ tenantId: rows[0]?.id ?? '' }).expect(400);
  });

  it('el detalle de un colegio recién preparado trae su admin, 0 estudiantes y la versión del schema', async () => {
    const adminEmail = uniqueEmail();
    const created = await createSchool({
      name: `Detalle ${tag}`,
      daneCode: randomDane(),
      neighborhoodId,
      adminEmail,
    });
    expect(created.status).toBe(202);
    await waitUntilSettled(created.body.id);

    const detail = await api()
      .get(`/tenants/${created.body.id}`)
      .set('Authorization', superAdmin)
      .expect(200);
    expect(detail.body).toMatchObject({
      id: created.body.id,
      status: 'ACTIVE',
      neighborhood: { id: neighborhoodId, name: expect.any(String) },
      admins: [{ id: expect.any(String), email: adminEmail, status: 'PENDING_ACTIVATION' }],
      studentCount: 0,
      schemaVersion: latestTenantMigration(),
      provisioningError: null,
    });
    // El nombre del schema es interno: no sale en la respuesta.
    const { schemaName } = await db.tenant.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(JSON.stringify(detail.body)).not.toContain(schemaName);
  }, 60_000);

  it('un colegio en ERROR muestra su mensaje y no consulta un schema que no existe', async () => {
    const detail = await api()
      .get(`/tenants/${rows[1]?.id}`)
      .set('Authorization', superAdmin)
      .expect(200);
    expect(detail.body).toMatchObject({
      status: 'ERROR',
      admins: [],
      studentCount: 0,
      schemaVersion: null,
      provisioningError: 'No se pudo crear el schema.',
    });
  });

  it('id inexistente → 404 e id que no es UUID → 400', async () => {
    const missing = await api()
      .get(`/tenants/${randomUUID()}`)
      .set('Authorization', superAdmin)
      .expect(404);
    expect(missing.body).toMatchObject({
      code: 'NOT_FOUND',
      message: 'No encontramos ese colegio.',
    });
    await api().get('/tenants/no-es-uuid').set('Authorization', superAdmin).expect(400);
  });
});

describe('Editar, desactivar y reactivar un colegio (HU-25)', () => {
  const password = 'una-clave-larga-123';
  let tenantId: string;
  let adminEmail: string;

  const patch = (body: Record<string, unknown>, id = tenantId) =>
    api().patch(`/tenants/${id}`).set('Authorization', superAdmin).send(body);
  const setActive = (action: 'activate' | 'deactivate', id = tenantId) =>
    api().post(`/tenants/${id}/${action}`).set('Authorization', superAdmin);
  const login = () => api().post('/auth/login').send({ email: adminEmail, password });
  const auditOf = (action: string) => db.auditLog.findMany({ where: { tenantId, action } });

  beforeAll(async () => {
    adminEmail = uniqueEmail();
    const response = await createSchool({
      name: 'Colegio editable',
      daneCode: randomDane(),
      neighborhoodId,
      adminEmail,
    });
    tenantId = response.body.id as string;
    await waitUntilSettled(tenantId);
    const line = mailLines.find((l) => l.includes('ADMIN_INVITATION') && l.includes(adminEmail));
    const token = /\/activate\/([A-Za-z0-9_-]{43})/.exec(line ?? '')?.[1];
    await api().post('/auth/activate').send({ token, password }).expect(200);
  }, 60_000);

  // afterAll borra usuarios, y las sesiones que abren estas pruebas tienen FK a ellos.
  afterAll(async () => {
    await db.refreshToken.deleteMany({
      where: { user: { memberships: { some: { tenantId } } } },
    });
  });

  it('guarda los cambios, permite borrar con null y audita solo los nombres de campo', async () => {
    const saved = await patch({
      name: '  Colegio   renombrado ',
      address: 'Calle 1 # 2-3',
      phone: '605 339 9999',
      email: ' Contacto@Colegio.EDU.co ',
      website: 'https://colegio.edu.co',
    }).expect(200);
    expect(saved.body).toMatchObject({
      name: 'Colegio renombrado',
      address: 'Calle 1 # 2-3',
      phone: '605 339 9999',
      email: 'contacto@colegio.edu.co',
      website: 'https://colegio.edu.co',
    });

    const cleared = await patch({ phone: null }).expect(200);
    expect(cleared.body).toMatchObject({ phone: null, address: 'Calle 1 # 2-3' });
    // Guardar lo mismo no deja otra fila de auditoría.
    await patch({ phone: null, name: 'Colegio renombrado' }).expect(200);

    const audit = await auditOf('TENANT_UPDATED');
    expect(audit.map((a) => a.metadata)).toEqual(
      expect.arrayContaining([
        { fields: ['name', 'address', 'phone', 'email', 'website'] },
        { fields: ['phone'] },
      ]),
    );
    expect(audit).toHaveLength(2);
    expect(JSON.stringify(audit)).not.toContain('contacto@');
  });

  it.each([
    ['daneCode', { daneCode: '108001000001' }],
    ['slug', { slug: 'x' }],
    ['status', { status: 'INACTIVE' }],
    ['latitude', { latitude: 10.9 }],
    ['nombre null', { name: null }],
    ['barrio null', { neighborhoodId: null }],
    ['barrio inexistente', { neighborhoodId: 32_000 }],
    ['correo inválido', { email: 'no-es-correo' }],
    ['sitio web con javascript:', { website: 'javascript:alert(1)' }],
    ['teléfono con letras', { phone: 'llámame' }],
  ])('%s → 400 y no cambia nada', async (_case, body) => {
    const before = await db.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    const response = await patch(body).expect(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
    expect(await db.tenant.findUniqueOrThrow({ where: { id: tenantId } })).toEqual(before);
  });

  it('al desactivar nadie entra ni refresca y los datos se conservan; al reactivar vuelve a entrar', async () => {
    const session = await login().expect(200);
    const cookie = (session.headers['set-cookie'] as unknown as string[])[0]!.split(';', 1)[0]!;
    const membershipsBefore = await db.tenantMembership.findMany({ where: { tenantId } });
    const { schemaName } = await db.tenant.findUniqueOrThrow({ where: { id: tenantId } });

    const off = await setActive('deactivate').expect(200);
    expect(off.body).toMatchObject({ id: tenantId, status: 'INACTIVE' });
    await login().expect(401);
    await api().post('/auth/refresh').set('Cookie', cookie).expect(401);
    expect(
      await db.refreshToken.count({
        where: { revokedAt: null, user: { memberships: { some: { tenantId } } } },
      }),
    ).toBe(0);
    expect(await db.tenantMembership.findMany({ where: { tenantId } })).toEqual(membershipsBefore);
    expect(await tablesOf(schemaName)).toContain('students');
    // Repetirlo no cambia nada ni vuelve a auditar.
    await setActive('deactivate').expect(200);
    expect(await auditOf('TENANT_DEACTIVATED')).toHaveLength(1);

    const on = await setActive('activate').expect(200);
    expect(on.body.status).toBe('ACTIVE');
    await setActive('activate').expect(200);
    expect(await auditOf('TENANT_REACTIVATED')).toHaveLength(1);
    // La sesión vieja sigue cerrada: hay que volver a iniciar sesión.
    await api().post('/auth/refresh').set('Cookie', cookie).expect(401);
    await login().expect(200);
  }, 60_000);

  it('un colegio en ERROR no se activa ni desactiva (409)', async () => {
    await db.tenant.update({ where: { id: tenantId }, data: { status: 'ERROR' } });
    const response = await setActive('deactivate').expect(409);
    expect(response.body.code).toBe('CONFLICT');
    await setActive('activate').expect(409);
    await db.tenant.update({ where: { id: tenantId }, data: { status: 'ACTIVE' } });
  });

  it('colegio inexistente → 404 e id que no es UUID → 400', async () => {
    await patch({ name: 'Otro nombre' }, randomUUID()).expect(404);
    await setActive('deactivate', randomUUID()).expect(404);
    await setActive('activate', randomUUID()).expect(404);
    await setActive('activate', 'no-es-uuid').expect(400);
  });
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
    await api().get('/tenants').expect(401);
    await api().get(`/tenants/${randomUUID()}`).expect(401);
    await api().patch(`/tenants/${randomUUID()}`).send({ name: 'Colegio' }).expect(401);
    await api().post(`/tenants/${randomUUID()}/deactivate`).expect(401);
    await api().post(`/tenants/${randomUUID()}/activate`).expect(401);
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
      await api().get('/tenants').set('Authorization', bearer(role, randomUUID())).expect(403);
      await api()
        .get(`/tenants/${randomUUID()}`)
        .set('Authorization', bearer(role, randomUUID()))
        .expect(403);
      await api()
        .patch(`/tenants/${randomUUID()}`)
        .set('Authorization', bearer(role, randomUUID()))
        .send({ name: 'Colegio' })
        .expect(403);
      for (const action of ['deactivate', 'activate']) {
        await api()
          .post(`/tenants/${randomUUID()}/${action}`)
          .set('Authorization', bearer(role, randomUUID()))
          .expect(403);
      }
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
