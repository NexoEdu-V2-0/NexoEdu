import { setTimeout as sleep } from 'node:timers/promises';
import type { TenantMigrationRepository } from './tenant-migration.repository';
import type { TenantMigrator } from './tenant-migrator';
import type { MigrationReport } from './tenant-migration.rules';

/**
 * Número del candado (`pg_advisory_lock`) del runner de migraciones tenant.
 * Es un número cualquiera, pero fijo: todas las ejecuciones usan el mismo para
 * que dos despliegues a la vez no migren los mismos colegios al tiempo. Si otra
 * parte del sistema necesita un candado, que use otro número.
 */
export const TENANT_MIGRATIONS_LOCK_KEY = 2026_1208n;

/** Cuánto espera el runner por el candado antes de rendirse (criterio de HU-08). */
export const LOCK_WAIT_MS = 10_000;

/** Se lanza cuando otra ejecución del runner tiene el candado. */
export class MigrationsLockedError extends Error {
  constructor() {
    super('Ya hay otra ejecución de las migraciones de colegios. Intenta de nuevo cuando termine.');
  }
}

/**
 * Toma el candado, migra todos los colegios y lo suelta, aunque algo falle.
 * @param repository de dónde sale el candado. Debe usar una conexión de sesión
 *   (DIRECT_URL): en el pooler de transacciones el candado se perdería.
 * @param migrator quien migra cada colegio.
 * @param waitMs cuánto esperar por el candado (las pruebas usan menos).
 * @returns un reporte por colegio.
 * @throws MigrationsLockedError si no consigue el candado a tiempo.
 */
export async function runTenantMigrations(
  repository: TenantMigrationRepository,
  migrator: TenantMigrator,
  waitMs = LOCK_WAIT_MS,
): Promise<MigrationReport[]> {
  // pg_try_advisory_lock no espera, así que lo reintentamos cada medio segundo
  // hasta waitMs. Es más fácil de seguir que jugar con lock_timeout.
  const deadline = Date.now() + waitMs;
  while (!(await repository.tryLock(TENANT_MIGRATIONS_LOCK_KEY))) {
    if (Date.now() >= deadline) throw new MigrationsLockedError();
    await sleep(500);
  }
  try {
    return await migrator.migrateAll();
  } finally {
    await repository.unlock(TENANT_MIGRATIONS_LOCK_KEY);
  }
}
