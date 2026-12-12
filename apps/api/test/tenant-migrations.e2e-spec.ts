/**
 * HU-08: runner de migraciones de colegios contra un Postgres de verdad.
 * Cubre los 4 casos de la tarea T1.5: aplica a dos colegios, la segunda vez no
 * hace nada, un schema roto queda FAILED sin frenar al otro, y una segunda
 * ejecución al mismo tiempo se detiene por el candado.
 */
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Prisma, PrismaClient } from '../src/generated/core/client';
import { loadMigrationConfig } from '../src/config/env';
import { TenantMigrationRepository } from '../src/tenant-platform/migrations/tenant-migration.repository';
import {
  MigrationsLockedError,
  runTenantMigrations,
  TENANT_MIGRATIONS_LOCK_KEY,
} from '../src/tenant-platform/migrations/tenant-migration-runner';
import {
  latestTenantMigration,
  TenantMigrator,
} from '../src/tenant-platform/migrations/tenant-migrator';
import {
  assertTenantSchemaName,
  type MigrationReport,
} from '../src/tenant-platform/migrations/tenant-migration.rules';

const { directUrl } = loadMigrationConfig();
const newSchema = () => `tenant_${randomBytes(6).toString('hex')}`;
const schemaA = newSchema();
const schemaB = newSchema();
const brokenSchema = newSchema();
const ourSchemas = [schemaA, schemaB, brokenSchema];
const tenantIds: string[] = [];

/** Cliente de una sola conexión, como el del script: el candado vive en la sesión. */
const sessionClient = () =>
  new PrismaClient({
    adapter: new PrismaPg({ connectionString: directUrl, max: 1, idleTimeoutMillis: 0 }),
  });

const db = sessionClient();
const repository = new TenantMigrationRepository(db);
const migrator = new TenantMigrator(repository, directUrl);

/**
 * Identificador citado de un schema de prueba para $executeRaw. Se valida con la
 * regex antes de usarlo (nada de $executeRawUnsafe). En HU-19 llega tenantSql().
 */
const schemaId = (schema: string) => {
  assertTenantSchemaName(schema);
  return Prisma.raw(`"${schema}"`);
};

/** Solo los reportes de los colegios de esta prueba (la base de e2e puede tener otros). */
const ours = (reports: MigrationReport[]) =>
  Object.fromEntries(
    reports.filter((r) => ourSchemas.includes(r.schemaName)).map((r) => [r.schemaName, r]),
  );

async function createTenant(schemaName: string, status: 'ACTIVE' | 'PROVISIONING' | 'ERROR') {
  const neighborhood = await db.neighborhood.findFirstOrThrow();
  const code = randomBytes(6).toString('hex');
  const tenant = await db.tenant.create({
    data: {
      name: `Colegio de prueba ${code}`,
      daneCode: String(parseInt(code, 16)).padStart(12, '0').slice(0, 12),
      slug: `prueba-${code}`,
      schemaName,
      neighborhoodId: neighborhood.id,
      status,
    },
  });
  tenantIds.push(tenant.id);
}

beforeAll(async () => {
  await createTenant(schemaA, 'ACTIVE');
  await createTenant(schemaB, 'PROVISIONING');
  await createTenant(brokenSchema, 'ERROR');
  // "Roto": el schema ya tiene una tabla que no es de Prisma, así que migrate
  // deploy se niega a aplicar (P3005).
  await db.$executeRaw`CREATE SCHEMA ${schemaId(brokenSchema)}`;
  await db.$executeRaw`CREATE TABLE ${schemaId(brokenSchema)}.intruder (id int)`;
}, 30_000);

afterAll(async () => {
  try {
    await db.tenantMigrationRun.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await db.tenant.deleteMany({ where: { id: { in: tenantIds } } });
    for (const schema of ourSchemas) {
      await db.$executeRaw`DROP SCHEMA IF EXISTS ${schemaId(schema)} CASCADE`;
    }
  } finally {
    await db.$disconnect();
  }
});

describe('db:migrate:tenants (HU-08)', () => {
  it('aplica las migraciones a cada colegio y reporta el roto sin frenar a los demás', async () => {
    const reports = ours(await runTenantMigrations(repository, migrator));

    expect(reports[schemaA]).toMatchObject({ result: 'APPLIED', error: null });
    expect(reports[schemaA].appliedMigrations).toContain(latestTenantMigration());
    expect(reports[schemaB]).toMatchObject({ result: 'APPLIED', error: null });
    expect(reports[brokenSchema].result).toBe('FAILED');
    expect(reports[brokenSchema].error).toContain('P3005');

    // Cada colegio tiene su propia tabla students; public no recibe ninguna.
    const tables = await db.$queryRaw<{ table_schema: string }[]>`
      SELECT table_schema FROM information_schema.tables WHERE table_name = 'students'`;
    const schemas = tables.map((t) => t.table_schema);
    expect(schemas).toEqual(expect.arrayContaining([schemaA, schemaB]));
    expect(schemas).not.toContain('public');

    // Queda el registro en public: historial y versión del schema.
    const tenantA = await db.tenant.findUniqueOrThrow({ where: { schemaName: schemaA } });
    expect(tenantA.schemaVersion).toBe(latestTenantMigration());
    const failedRuns = await db.tenantMigrationRun.count({
      where: { tenant: { schemaName: brokenSchema }, status: 'FAILED' },
    });
    expect(failedRuns).toBe(1);
  }, 60_000);

  it('la segunda ejecución no aplica nada', async () => {
    const reports = ours(await runTenantMigrations(repository, migrator));

    expect(reports[schemaA]).toMatchObject({ result: 'SKIPPED', appliedMigrations: [] });
    expect(reports[schemaB]).toMatchObject({ result: 'SKIPPED', appliedMigrations: [] });
  }, 60_000);

  it('si otra ejecución tiene el candado, sale con error en vez de migrar', async () => {
    // Otra "ejecución" con su propia conexión toma el candado primero.
    const other = sessionClient();
    const otherRepository = new TenantMigrationRepository(other);
    try {
      expect(await otherRepository.tryLock(TENANT_MIGRATIONS_LOCK_KEY)).toBe(true);
      await expect(runTenantMigrations(repository, migrator, 1_000)).rejects.toBeInstanceOf(
        MigrationsLockedError,
      );
    } finally {
      await otherRepository.unlock(TENANT_MIGRATIONS_LOCK_KEY);
      await other.$disconnect();
    }
    // Ya libre, se puede volver a correr.
    await expect(runTenantMigrations(repository, migrator, 1_000)).resolves.toBeDefined();
  }, 60_000);
});
