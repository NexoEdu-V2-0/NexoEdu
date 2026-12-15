import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DryRunResult, TenantDryRunner } from './tenant-dry-runner';
import type { AppliedMigrationRow, TenantMigrationRepository } from './tenant-migration.repository';
import {
  InvalidTenantMigrationError,
  latestTenantMigration,
  readTenantMigrations,
  TenantMigrator,
  type PrismaDeployRunner,
  type PrismaResolveRunner,
} from './tenant-migrator';

const SCHEMA_A = 'tenant_aaaaaaaaaaaa';
const SCHEMA_B = 'tenant_bbbbbbbbbbbb';
const DIRECT_URL = 'postgresql://u:p@localhost:5432/db';
const APPLIED_OUTPUT = 'migrations/\n  └─ 20261211220754_tenant_init/\n    └─ migration.sql\n';

/** Repositorio falso: guarda en memoria lo que el migrator le pide. */
function fakeRepository(
  schemas = [SCHEMA_A, SCHEMA_B],
  states: Record<string, AppliedMigrationRow[]> = {},
) {
  const tenants = schemas.map((schemaName, index) => ({ id: `id-${index}`, schemaName }));
  return {
    listTenantsToMigrate: vi.fn(async () => tenants),
    findTenantBySchema: vi.fn(
      async (schemaName: string) => tenants.find((t) => t.schemaName === schemaName) ?? null,
    ),
    listMigrationStates: vi.fn(async (schemaName: string) => states[schemaName] ?? []),
    recordRuns: vi.fn(async () => undefined),
    updateSchemaVersion: vi.fn(async () => undefined),
  };
}

const DRY_RUN_OK: DryRunResult = { failedMigration: null, error: null, skipped: [] };

function createMigrator(
  repository: ReturnType<typeof fakeRepository>,
  runDeploy: (url: string) => Promise<string>,
  options: ConstructorParameters<typeof TenantMigrator>[3] = {},
) {
  return new TenantMigrator(
    repository as unknown as TenantMigrationRepository,
    DIRECT_URL,
    runDeploy,
    // Por defecto el ensayo pasa, para no tocar una base en las pruebas unitarias.
    { runDryRun: async () => DRY_RUN_OK, ...options },
  );
}

const wrap = (body: string) => `DO $migration$ BEGIN\n  ${body}\nEND $migration$;\n`;

/** Carpeta temporal con migraciones de mentira: `{ nombre: sql }`. */
const tempDirs: string[] = [];
function migrationsDir(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'tenant-migrations-'));
  tempDirs.push(dir);
  for (const [name, sql] of Object.entries(files)) {
    mkdirSync(path.join(dir, name));
    writeFileSync(path.join(dir, name, 'migration.sql'), sql);
  }
  return dir;
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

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
    const report = await createMigrator(
      repository,
      async () => 'No pending migrations to apply.',
    ).migrateSchema(SCHEMA_A);

    expect(report.result).toBe('SKIPPED');
    expect(repository.recordRuns).toHaveBeenCalledWith([
      expect.objectContaining({ status: 'SKIPPED', migrationName: latestTenantMigration() }),
    ]);
  });

  it('si el CLI falla devuelve FAILED sin lanzar y no mueve schema_version', async () => {
    const repository = fakeRepository();
    const failure = Object.assign(new Error('Command failed'), {
      stdout: '',
      stderr: 'Error: P3005',
    });
    const report = await createMigrator(repository, async () =>
      Promise.reject(failure),
    ).migrateSchema(SCHEMA_A);

    expect(report).toMatchObject({ result: 'FAILED', error: 'Error: P3005' });
    expect(repository.recordRuns).toHaveBeenCalledWith([
      expect.objectContaining({ status: 'FAILED', error: 'Error: P3005' }),
    ]);
    expect(repository.updateSchemaVersion).not.toHaveBeenCalled();
  });

  it('rechaza un nombre inválido antes de llamar al CLI', async () => {
    const runDeploy = vi.fn<PrismaDeployRunner>(async () => '');
    await expect(
      createMigrator(fakeRepository(), runDeploy).migrateSchema('public'),
    ).rejects.toThrow();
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

describe('readTenantMigrations', () => {
  it('lee las migraciones ordenadas por nombre', () => {
    const dir = migrationsDir({ '2_b': 'SELECT 2;', '1_a': 'SELECT 1;' });
    expect(readTenantMigrations(dir)).toEqual([
      { name: '1_a', sql: 'SELECT 1;' },
      { name: '2_b', sql: 'SELECT 2;' },
    ]);
  });
});

describe('TenantMigrator.migrateAll con el ADR 0015', () => {
  const OK = '20261220000000_add_column';

  it('si una migración no tiene DO, lanza y no aplica nada', async () => {
    const dir = migrationsDir({ '20261220000000_bad': 'ALTER TABLE a ADD COLUMN b int;' });
    const runDeploy = vi.fn<PrismaDeployRunner>(async () => APPLIED_OUTPUT);
    const migrator = createMigrator(fakeRepository(), runDeploy, { migrationsDir: dir });

    await expect(migrator.migrateAll()).rejects.toBeInstanceOf(InvalidTenantMigrationError);
    expect(runDeploy).not.toHaveBeenCalled();
  });

  it('migrateSchema también rechaza una migración sin DO, sin lanzar', async () => {
    const dir = migrationsDir({ '20261220000000_bad': 'ALTER TABLE a ADD COLUMN b int;' });
    const runDeploy = vi.fn<PrismaDeployRunner>(async () => APPLIED_OUTPUT);
    const report = await createMigrator(fakeRepository(), runDeploy, {
      migrationsDir: dir,
    }).migrateSchema(SCHEMA_A);

    expect(report).toMatchObject({ result: 'FAILED' });
    expect(report.error).toContain('20261220000000_bad');
    expect(runDeploy).not.toHaveBeenCalled();
  });

  it('si el ensayo falla en un colegio, no se aplica en ninguno', async () => {
    const dir = migrationsDir({ [OK]: wrap('SELECT 1;') });
    const runDeploy = vi.fn<PrismaDeployRunner>(async () => APPLIED_OUTPUT);
    const repository = fakeRepository();
    const runDryRun = vi.fn<TenantDryRunner>(async (schemaName) =>
      schemaName === SCHEMA_B
        ? { failedMigration: OK, error: 'duplicado', skipped: [] }
        : DRY_RUN_OK,
    );
    const reports = await createMigrator(repository, runDeploy, {
      migrationsDir: dir,
      runDryRun,
    }).migrateAll();

    expect(runDeploy).not.toHaveBeenCalled();
    expect(reports).toEqual([
      { schemaName: SCHEMA_A, result: 'NOT_RUN', appliedMigrations: [], error: null },
      {
        schemaName: SCHEMA_B,
        result: 'FAILED',
        appliedMigrations: [],
        error: `ensayo falló en ${OK}: duplicado`,
      },
    ]);
    // Solo el colegio que falló deja fila en el historial.
    expect(repository.recordRuns).toHaveBeenCalledTimes(1);
    expect(repository.recordRuns).toHaveBeenCalledWith([
      expect.objectContaining({ tenantId: 'id-1', migrationName: OK, status: 'FAILED' }),
    ]);
  });

  it('ensaya solo lo pendiente de cada colegio', async () => {
    const dir = migrationsDir({ '1_old': wrap('SELECT 1;'), '2_new': wrap('SELECT 2;') });
    const repository = fakeRepository([SCHEMA_A], {
      [SCHEMA_A]: [{ name: '1_old', state: 'APPLIED' }],
    });
    const runDryRun = vi.fn<TenantDryRunner>(async () => DRY_RUN_OK);
    await createMigrator(repository, async () => APPLIED_OUTPUT, {
      migrationsDir: dir,
      runDryRun,
    }).migrateAll();

    expect(runDryRun).toHaveBeenCalledWith(SCHEMA_A, [{ name: '2_new', sql: wrap('SELECT 2;') }]);
  });

  it('una migración fallida con DO se resuelve y luego se aplica', async () => {
    const dir = migrationsDir({ [OK]: wrap('SELECT 1;') });
    const repository = fakeRepository([SCHEMA_A], { [SCHEMA_A]: [{ name: OK, state: 'FAILED' }] });
    const calls: string[] = [];
    const runResolve = vi.fn<PrismaResolveRunner>(async () => {
      calls.push('resolve');
    });
    const runDeploy = vi.fn<PrismaDeployRunner>(async () => {
      calls.push('deploy');
      return `migrations/\n  └─ ${OK}/\n`;
    });
    const runDryRun = vi.fn<TenantDryRunner>(async () => DRY_RUN_OK);
    const reports = await createMigrator(repository, runDeploy, {
      migrationsDir: dir,
      runResolve,
      runDryRun,
    }).migrateAll();

    expect(runResolve).toHaveBeenCalledWith(expect.stringContaining(SCHEMA_A), OK);
    expect(calls).toEqual(['resolve', 'deploy']);
    expect(runDryRun).toHaveBeenCalledOnce();
    expect(reports[0]).toMatchObject({ result: 'APPLIED', appliedMigrations: [OK] });
  });

  it('una migración fallida sin DO deja el colegio FAILED, sin resolve, y los demás siguen', async () => {
    // La legacy no lleva DO: es el caso real de tenant_init a medias.
    const legacy = '20261211220754_tenant_init';
    const legacyDir = migrationsDir({
      [legacy]: 'CREATE TABLE a (id int);',
      [OK]: wrap('SELECT 1;'),
    });
    const repository = fakeRepository([SCHEMA_A, SCHEMA_B], {
      [SCHEMA_A]: [{ name: legacy, state: 'FAILED' }],
    });
    const runResolve = vi.fn<PrismaResolveRunner>(async () => undefined);
    const runDeploy = vi.fn<PrismaDeployRunner>(async () => APPLIED_OUTPUT);
    const reports = await createMigrator(repository, runDeploy, {
      migrationsDir: legacyDir,
      runResolve,
    }).migrateAll();

    expect(runResolve).not.toHaveBeenCalled();
    expect(reports[0]).toMatchObject({ schemaName: SCHEMA_A, result: 'FAILED' });
    expect(reports[0].error).toContain('revisar a mano');
    expect(reports[1]).toMatchObject({ schemaName: SCHEMA_B, result: 'APPLIED' });
    expect(runDeploy).toHaveBeenCalledTimes(1);
  });

  it('avisa las migraciones no-transaction que no se pudieron ensayar', async () => {
    const dir = migrationsDir({ [OK]: '-- no-transaction: concurrently\nSELECT 1;' });
    const log = vi.fn();
    const runDryRun = vi.fn<TenantDryRunner>(async () => ({ ...DRY_RUN_OK, skipped: [OK] }));
    await createMigrator(fakeRepository([SCHEMA_A]), async () => APPLIED_OUTPUT, {
      migrationsDir: dir,
      runDryRun,
      log,
    }).migrateAll();

    expect(log).toHaveBeenCalledWith(expect.stringContaining(OK));
  });
});
