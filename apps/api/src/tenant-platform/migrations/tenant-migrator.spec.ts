import { describe, expect, it, vi } from 'vitest';
import type { TenantMigrationRepository } from './tenant-migration.repository';
import { latestTenantMigration, TenantMigrator, type PrismaDeployRunner } from './tenant-migrator';

const SCHEMA_A = 'tenant_aaaaaaaaaaaa';
const SCHEMA_B = 'tenant_bbbbbbbbbbbb';
const DIRECT_URL = 'postgresql://u:p@localhost:5432/db';
const APPLIED_OUTPUT = 'migrations/\n  └─ 20261211220754_tenant_init/\n    └─ migration.sql\n';

/** Repositorio falso: guarda en memoria lo que el migrator le pide. */
function fakeRepository(schemas = [SCHEMA_A, SCHEMA_B]) {
  const tenants = schemas.map((schemaName, index) => ({ id: `id-${index}`, schemaName }));
  return {
    listTenantsToMigrate: vi.fn(async () => tenants),
    findTenantBySchema: vi.fn(
      async (schemaName: string) => tenants.find((t) => t.schemaName === schemaName) ?? null,
    ),
    recordRuns: vi.fn(async () => undefined),
    updateSchemaVersion: vi.fn(async () => undefined),
  };
}

function createMigrator(repository: ReturnType<typeof fakeRepository>, runDeploy: (url: string) => Promise<string>) {
  return new TenantMigrator(repository as unknown as TenantMigrationRepository, DIRECT_URL, runDeploy);
}

describe('TenantMigrator.migrateSchema', () => {
  it('llama al CLI con el schema en la URL y registra lo aplicado', async () => {
    const repository = fakeRepository();
    const runDeploy = vi.fn<PrismaDeployRunner>(async () => APPLIED_OUTPUT);
    const report = await createMigrator(repository, runDeploy).migrateSchema(SCHEMA_A);

    expect(new URL(runDeploy.mock.calls[0][0]).searchParams.get('schema')).toBe(SCHEMA_A);
    expect(report).toEqual({
      schemaName: SCHEMA_A,
      result: 'APPLIED',
      appliedMigrations: ['20261211220754_tenant_init'],
      error: null,
    });
    expect(repository.recordRuns).toHaveBeenCalledWith([
      expect.objectContaining({ tenantId: 'id-0', status: 'APPLIED', error: null }),
    ]);
    expect(repository.updateSchemaVersion).toHaveBeenCalledWith('id-0', latestTenantMigration());
  });

  it('si no había pendientes queda SKIPPED', async () => {
    const repository = fakeRepository();
    const report = await createMigrator(repository, async () => 'No pending migrations to apply.').migrateSchema(SCHEMA_A);

    expect(report.result).toBe('SKIPPED');
    expect(repository.recordRuns).toHaveBeenCalledWith([
      expect.objectContaining({ status: 'SKIPPED', migrationName: latestTenantMigration() }),
    ]);
  });

  it('si el CLI falla devuelve FAILED sin lanzar y no mueve schema_version', async () => {
    const repository = fakeRepository();
    const failure = Object.assign(new Error('Command failed'), { stdout: '', stderr: 'Error: P3005' });
    const report = await createMigrator(repository, async () => Promise.reject(failure)).migrateSchema(SCHEMA_A);

    expect(report).toMatchObject({ result: 'FAILED', error: 'Error: P3005' });
    expect(repository.recordRuns).toHaveBeenCalledWith([
      expect.objectContaining({ status: 'FAILED', error: 'Error: P3005' }),
    ]);
    expect(repository.updateSchemaVersion).not.toHaveBeenCalled();
  });

  it('rechaza un nombre inválido antes de llamar al CLI', async () => {
    const runDeploy = vi.fn<PrismaDeployRunner>(async () => '');
    await expect(createMigrator(fakeRepository(), runDeploy).migrateSchema('public')).rejects.toThrow();
    expect(runDeploy).not.toHaveBeenCalled();
  });

  it('rechaza un schema que no es de ningún colegio', async () => {
    const migrator = createMigrator(fakeRepository([SCHEMA_A]), async () => '');
    await expect(migrator.migrateSchema(SCHEMA_B)).rejects.toThrow(/No hay un colegio/);
  });
});

describe('TenantMigrator.migrateAll', () => {
  it('sigue con los demás colegios aunque uno falle', async () => {
    const repository = fakeRepository();
    const runDeploy = vi.fn(async (url: string) => {
      if (url.includes(SCHEMA_A)) throw new Error('Error: falló A');
      return APPLIED_OUTPUT;
    });
    const reports = await createMigrator(repository, runDeploy).migrateAll();

    expect(reports.map((r) => [r.schemaName, r.result])).toEqual([
      [SCHEMA_A, 'FAILED'],
      [SCHEMA_B, 'APPLIED'],
    ]);
  });
});
