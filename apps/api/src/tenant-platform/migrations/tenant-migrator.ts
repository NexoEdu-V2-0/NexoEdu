import { execFile } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { promisify } from 'node:util';
import { TenantMigrationRepository, type MigrationRunRecord } from './tenant-migration.repository';
import {
  assertTenantSchemaName,
  parseAppliedMigrations,
  summarizeMigrationError,
  withSchema,
  type MigrationReport,
} from './tenant-migration.rules';

const execFileAsync = promisify(execFile);

/** Carpeta de la API (apps/api). Desde src/ o dist/ siempre está tres niveles arriba. */
const API_ROOT = path.resolve(__dirname, '../../..');
const TENANT_CONFIG = path.join(API_ROOT, 'prisma.tenant.config.ts');
const TENANT_MIGRATIONS_DIR = path.join(API_ROOT, 'prisma/tenant/migrations');

/**
 * Corre `prisma migrate deploy` contra una URL y devuelve lo que imprimió.
 * Si el CLI falla, lanza el error de execFile (trae stdout y stderr).
 */
export type PrismaDeployRunner = (migrationUrl: string) => Promise<string>;

/**
 * Llama al CLI de Prisma con el mismo Node que corre la API o el script.
 * Lo hacemos así y no con `pnpm prisma` porque en Windows `pnpm` es un .cmd y
 * execFile no lo encuentra (nos pasó en el spike de la HU-70).
 */
export const runPrismaDeploy: PrismaDeployRunner = async (migrationUrl) => {
  const prismaCli = createRequire(__filename).resolve('prisma/build/index.js');
  const { stdout } = await execFileAsync(
    process.execPath,
    [prismaCli, 'migrate', 'deploy', '--config', TENANT_CONFIG],
    { cwd: API_ROOT, env: { ...process.env, DIRECT_URL: migrationUrl }, encoding: 'utf8' },
  );
  return stdout;
};

/**
 * Nombre de la migración tenant más reciente que hay en el repo.
 * Prisma las nombra con la fecha al inicio, así que ordenarlas por nombre las
 * deja en el orden en que se aplican.
 */
export function latestTenantMigration(dir = TENANT_MIGRATIONS_DIR): string {
  const names = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const latest = names.at(-1);
  if (!latest) throw new Error('No hay migraciones tenant en prisma/tenant/migrations');
  return latest;
}

/**
 * Aplica las migraciones de `prisma/tenant/migrations` al schema de cada
 * colegio (HU-08, contratos.md §7). Lo usan el runner `db:migrate:tenants` y
 * el provisioning de un colegio nuevo (HU-22).
 *
 * Estrategia del ADR 0006: `prisma migrate deploy` con `DIRECT_URL?schema=<schema>`.
 * Cada schema guarda su propia `_prisma_migrations`, así que volver a correrlo
 * solo aplica lo que falte.
 */
export class TenantMigrator {
  /**
   * @param repository acceso a public (colegios, historial).
   * @param directUrl DIRECT_URL: conexión de sesión, nunca el pooler de transacciones.
   * @param runDeploy quién llama al CLI. Las pruebas pueden pasar uno falso.
   */
  constructor(
    private readonly repository: TenantMigrationRepository,
    private readonly directUrl: string,
    private readonly runDeploy: PrismaDeployRunner = runPrismaDeploy,
  ) {}

  /**
   * Migra un colegio y deja registro en `tenant_migration_runs` y `tenants.schema_version`.
   *
   * No lanza si la migración falla: devuelve `result: 'FAILED'` para que el
   * runner pueda seguir con los demás colegios y el provisioning marque ERROR.
   * @param schemaName schema del colegio (`tenant_` + 12 hex).
   * @returns qué pasó con ese colegio.
   * @throws Error si el nombre es inválido o no hay un colegio con ese schema.
   */
  async migrateSchema(schemaName: string): Promise<MigrationReport> {
    // Se valida antes de armar la URL: el nombre nunca llega al CLI sin revisar.
    assertTenantSchemaName(schemaName);
    const tenant = await this.repository.findTenantBySchema(schemaName);
    if (!tenant) throw new Error(`No hay un colegio registrado con el schema ${schemaName}`);

    const target = latestTenantMigration();
    const startedAt = new Date();
    let applied: string[];
    let error: string | null = null;
    try {
      const output = await this.runDeploy(withSchema(this.directUrl, schemaName));
      applied = parseAppliedMigrations(output);
    } catch (failure) {
      // Si falló a mitad, las que alcanzaron a aplicarse salen en el stdout del error.
      const stdout = (failure as { stdout?: unknown }).stdout;
      applied = typeof stdout === 'string' ? parseAppliedMigrations(stdout) : [];
      error = summarizeMigrationError(failure);
    }
    const finishedAt = new Date();

    await this.repository.recordRuns(
      buildRunRecords(tenant.id, applied, error, target, startedAt, finishedAt),
    );
    // schema_version = la última que de verdad quedó aplicada en el colegio.
    const version = error === null ? target : applied.at(-1);
    if (version) await this.repository.updateSchemaVersion(tenant.id, version);

    return {
      schemaName,
      result: error !== null ? 'FAILED' : applied.length > 0 ? 'APPLIED' : 'SKIPPED',
      appliedMigrations: applied,
      error,
    };
  }

  /**
   * Migra todos los colegios ACTIVE, PROVISIONING y ERROR, uno por uno.
   * Si uno falla sigue con el siguiente: ningún colegio se salta en silencio.
   * @returns un reporte por colegio, en orden de creación.
   */
  async migrateAll(): Promise<MigrationReport[]> {
    const tenants = await this.repository.listTenantsToMigrate();
    const reports: MigrationReport[] = [];
    for (const tenant of tenants) {
      try {
        reports.push(await this.migrateSchema(tenant.schemaName));
      } catch (failure) {
        // Por ejemplo, un schema_name inválido en la base: se reporta y se sigue.
        reports.push({
          schemaName: tenant.schemaName,
          result: 'FAILED',
          appliedMigrations: [],
          error: summarizeMigrationError(failure),
        });
      }
    }
    return reports;
  }
}

/**
 * Arma las filas de `tenant_migration_runs` de una ejecución: una APPLIED por
 * cada migración aplicada, más una FAILED si falló o una SKIPPED si no había nada.
 */
function buildRunRecords(
  tenantId: string,
  applied: string[],
  error: string | null,
  target: string,
  startedAt: Date,
  finishedAt: Date,
): MigrationRunRecord[] {
  const base = { tenantId, startedAt, finishedAt };
  const records: MigrationRunRecord[] = applied.map((migrationName) => ({
    ...base,
    migrationName,
    status: 'APPLIED',
    error: null,
  }));
  if (error !== null) {
    records.push({ ...base, migrationName: target, status: 'FAILED', error });
  } else if (applied.length === 0) {
    records.push({ ...base, migrationName: target, status: 'SKIPPED', error: null });
  }
  return records;
}
