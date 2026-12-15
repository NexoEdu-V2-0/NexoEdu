import { execFile } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { promisify } from 'node:util';
import { createTenantDryRunner, type TenantDryRunner } from './tenant-dry-runner';
import {
  TenantMigrationRepository,
  type MigrationRunRecord,
  type TenantToMigrate,
} from './tenant-migration.repository';
import {
  assertTenantSchemaName,
  checkTenantMigrationSql,
  findInvalidMigrations,
  parseAppliedMigrations,
  summarizeMigrationError,
  withSchema,
  type MigrationReport,
  type TenantMigrationFile,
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
 * Corre `prisma migrate resolve --rolled-back <migración>` contra una URL.
 * Le dice a Prisma que una migración fallida se deshizo, para que la reintente.
 */
export type PrismaResolveRunner = (migrationUrl: string, migrationName: string) => Promise<void>;

/** Igual que runPrismaDeploy: mismo Node y sin pasar por `pnpm`. */
export const runPrismaResolve: PrismaResolveRunner = async (migrationUrl, migrationName) => {
  const prismaCli = createRequire(__filename).resolve('prisma/build/index.js');
  await execFileAsync(
    process.execPath,
    [prismaCli, 'migrate', 'resolve', '--rolled-back', migrationName, '--config', TENANT_CONFIG],
    { cwd: API_ROOT, env: { ...process.env, DIRECT_URL: migrationUrl }, encoding: 'utf8' },
  );
};

/** Se lanza cuando hay migraciones tenant sin el bloque `DO` (ADR 0015). No se aplica nada. */
export class InvalidTenantMigrationError extends Error {
  constructor(readonly names: string[]) {
    super(
      `Estas migraciones tenant no van dentro de DO $migration$ ni tienen la marca ` +
        `"-- no-transaction:": ${names.join(', ')}. Créalas con "pnpm --filter api ` +
        `db:migrate:tenant:new <nombre>" y no se aplicó nada.`,
    );
  }
}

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
 * Lee de la carpeta cada migración tenant con su SQL, en el orden en que se aplican.
 * @param dir carpeta de migraciones (las pruebas pasan una temporal).
 * @returns nombre y contenido de cada `migration.sql`.
 */
export function readTenantMigrations(dir = TENANT_MIGRATIONS_DIR): TenantMigrationFile[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((name) => ({ name, sql: readFileSync(path.join(dir, name, 'migration.sql'), 'utf8') }));
}

/** Piezas que se pueden cambiar en las pruebas; todas tienen un valor por defecto. */
export interface TenantMigratorOptions {
  /** Carpeta de migraciones. Por defecto, `prisma/tenant/migrations`. */
  migrationsDir?: string;
  runResolve?: PrismaResolveRunner;
  runDryRun?: TenantDryRunner;
  /** Dónde se avisa lo que hace el runner (el script pasa console.log). */
  log?: (message: string) => void;
}

/** Lo que el runner decidió para un colegio antes de aplicar. */
interface TenantPlan {
  tenant: TenantToMigrate;
  /** Migraciones que le faltan, en orden. */
  pending: TenantMigrationFile[];
  /** Si no es null, este colegio no se toca en esta ejecución y se reporta FAILED. */
  blockedReason: string | null;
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
  private readonly migrationsDir: string;
  private readonly runResolve: PrismaResolveRunner;
  private readonly runDryRun: TenantDryRunner;
  private readonly log: (message: string) => void;

  /**
   * @param repository acceso a public (colegios, historial).
   * @param directUrl DIRECT_URL: conexión de sesión, nunca el pooler de transacciones.
   * @param runDeploy quién llama al CLI. Las pruebas pueden pasar uno falso.
   * @param options piezas que las pruebas pueden cambiar (carpeta, resolve, ensayo).
   */
  constructor(
    private readonly repository: TenantMigrationRepository,
    private readonly directUrl: string,
    private readonly runDeploy: PrismaDeployRunner = runPrismaDeploy,
    options: TenantMigratorOptions = {},
  ) {
    this.migrationsDir = options.migrationsDir ?? TENANT_MIGRATIONS_DIR;
    this.runResolve = options.runResolve ?? runPrismaResolve;
    this.runDryRun = options.runDryRun ?? createTenantDryRunner(directUrl);
    this.log = options.log ?? (() => undefined);
  }

  /**
   * Migra un colegio y deja registro en `tenant_migration_runs` y `tenants.schema_version`.
   *
   * No lanza si la migración falla: devuelve `result: 'FAILED'` para que el
   * runner pueda seguir con los demás colegios y el provisioning marque ERROR.
   * Aquí no hay ensayo: es el camino de un colegio nuevo, con el schema vacío.
   * @param schemaName schema del colegio (`tenant_` + 12 hex).
   * @returns qué pasó con ese colegio.
   * @throws Error si el nombre es inválido o no hay un colegio con ese schema.
   */
  async migrateSchema(schemaName: string): Promise<MigrationReport> {
    // Se valida antes de armar la URL: el nombre nunca llega al CLI sin revisar.
    assertTenantSchemaName(schemaName);
    const tenant = await this.repository.findTenantBySchema(schemaName);
    if (!tenant) throw new Error(`No hay un colegio registrado con el schema ${schemaName}`);

    // El provisioning también pasa por aquí: una migración sin DO no se aplica.
    const invalid = findInvalidMigrations(readTenantMigrations(this.migrationsDir));
    if (invalid.length > 0) {
      return failedReport(schemaName, new InvalidTenantMigrationError(invalid).message);
    }

    const target = latestTenantMigration(this.migrationsDir);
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
   * Migra todos los colegios ACTIVE, PROVISIONING y ERROR (ADR 0015):
   * 1) revisa que toda migración tenga el `DO`; 2) calcula lo pendiente de cada
   * colegio y resuelve las que fallaron antes; 3) ensaya lo pendiente en todos
   * con ROLLBACK; 4) solo si todos pasan, aplica de verdad, uno por uno.
   * @returns un reporte por colegio, en orden de creación.
   * @throws InvalidTenantMigrationError si hay migraciones sin `DO` (no se aplica nada).
   */
  async migrateAll(): Promise<MigrationReport[]> {
    const migrations = readTenantMigrations(this.migrationsDir);
    const invalid = findInvalidMigrations(migrations);
    if (invalid.length > 0) throw new InvalidTenantMigrationError(invalid);

    const tenants = await this.repository.listTenantsToMigrate();
    const plans: TenantPlan[] = [];
    for (const tenant of tenants) {
      plans.push(await this.planTenant(tenant, migrations));
    }

    const dryRunFailures = await this.dryRunAll(plans);
    const reports: MigrationReport[] = [];
    for (const plan of plans) {
      const schemaName = plan.tenant.schemaName;
      if (plan.blockedReason !== null) {
        reports.push(failedReport(schemaName, plan.blockedReason));
      } else if (dryRunFailures.has(schemaName)) {
        reports.push(failedReport(schemaName, dryRunFailures.get(schemaName) ?? ''));
      } else if (dryRunFailures.size > 0 && plan.pending.length > 0) {
        // Algún colegio falló el ensayo: este no se toca, para no dejar colegios a medias.
        reports.push({ schemaName, result: 'NOT_RUN', appliedMigrations: [], error: null });
      } else {
        reports.push(await this.migrateOne(schemaName));
      }
    }
    return reports;
  }

  /** Aplica de verdad a un colegio; si algo lanza, lo deja como FAILED y sigue el runner. */
  private async migrateOne(schemaName: string): Promise<MigrationReport> {
    try {
      return await this.migrateSchema(schemaName);
    } catch (failure) {
      // Por ejemplo, un schema_name inválido en la base: se reporta y se sigue.
      return failedReport(schemaName, summarizeMigrationError(failure));
    }
  }

  /**
   * Calcula qué le falta a un colegio. Si una migración quedó fallida de una
   * ejecución anterior, la resuelve solo cuando tiene el `DO` (ADR 0015, pieza 4):
   * sin él pudo quedar a medias y se revisa a mano.
   */
  private async planTenant(
    tenant: TenantToMigrate,
    migrations: TenantMigrationFile[],
  ): Promise<TenantPlan> {
    const { schemaName } = tenant;
    try {
      assertTenantSchemaName(schemaName);
      const states = await this.repository.listMigrationStates(schemaName);
      const applied = new Set(states.filter((s) => s.state === 'APPLIED').map((s) => s.name));
      const failed = states
        .filter((s) => s.state === 'FAILED' && !applied.has(s.name))
        .map((s) => s.name);

      for (const name of failed) {
        const migration = migrations.find((m) => m.name === name);
        if (!migration || checkTenantMigrationSql(migration.sql) !== 'DO_BLOCK') {
          const reason = `La migración ${name} falló antes y no tiene bloque DO: pudo quedar a medias, revisar a mano.`;
          return { tenant, pending: [], blockedReason: reason };
        }
        await this.runResolve(withSchema(this.directUrl, schemaName), name);
        this.log(`${schemaName}: se resolvió la migración fallida ${name} para reintentarla.`);
      }
      return {
        tenant,
        pending: migrations.filter((m) => !applied.has(m.name)),
        blockedReason: null,
      };
    } catch (failure) {
      return { tenant, pending: [], blockedReason: summarizeMigrationError(failure) };
    }
  }

  /**
   * Ensaya lo pendiente de cada colegio. Se prueban todos aunque alguno falle,
   * para que el reporte diga todo lo que hay que arreglar de una vez.
   * @returns el error por schema de los colegios donde falló el ensayo.
   */
  private async dryRunAll(plans: TenantPlan[]): Promise<Map<string, string>> {
    const failures = new Map<string, string>();
    for (const plan of plans) {
      if (plan.blockedReason !== null || plan.pending.length === 0) continue;
      const { schemaName, id } = plan.tenant;
      const result = await this.runDryRun(schemaName, plan.pending);
      for (const name of result.skipped) {
        this.log(`${schemaName}: ${name} es no-transaction y no se pudo ensayar.`);
      }
      if (result.error === null) continue;

      const migrationName = result.failedMigration ?? plan.pending[0].name;
      const message = result.failedMigration
        ? `ensayo falló en ${migrationName}: ${result.error}`
        : `ensayo falló: ${result.error}`;
      failures.set(schemaName, message);
      // Queda en el historial para ver qué colegio frenó el despliegue y por qué.
      const now = new Date();
      await this.repository.recordRuns([
        {
          tenantId: id,
          migrationName,
          status: 'FAILED',
          error: message,
          startedAt: now,
          finishedAt: now,
        },
      ]);
    }
    return failures;
  }
}

/** Reporte de un colegio que no se pudo migrar. */
function failedReport(schemaName: string, error: string): MigrationReport {
  return { schemaName, result: 'FAILED', appliedMigrations: [], error };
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
