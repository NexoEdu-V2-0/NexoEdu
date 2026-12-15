/**
 * Runner de migraciones de colegios (HU-08): `pnpm --filter api db:migrate:tenants`.
 *
 * Aplica las migraciones pendientes de prisma/tenant/migrations al schema de
 * cada colegio ACTIVE, PROVISIONING o ERROR, imprime una tabla con el
 * resultado de cada uno y sale con código 1 si alguno falló. Antes de aplicar
 * ensaya todo con ROLLBACK: si falla en un colegio, no se aplica en ninguno
 * (ADR 0015). Si otra ejecución ya está corriendo, espera hasta 10 s y luego
 * sale con error.
 *
 * Va después de `db:migrate:core` y `db:seed` en cada despliegue (contratos.md §4.2).
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/core/client';
import { loadMigrationConfig } from '../src/config/env';
import { TenantMigrationRepository } from '../src/tenant-platform/migrations/tenant-migration.repository';
import {
  InvalidTenantMigrationError,
  runPrismaDeploy,
  TenantMigrator,
} from '../src/tenant-platform/migrations/tenant-migrator';
import {
  formatMigrationReport,
  hasFailures,
  summarizeMigrationError,
} from '../src/tenant-platform/migrations/tenant-migration.rules';
import { runTenantMigrations } from '../src/tenant-platform/migrations/tenant-migration-runner';

async function main(): Promise<void> {
  const { directUrl } = loadMigrationConfig();
  // Una sola conexión y sin cerrarla por inactividad: el candado vive en la
  // sesión, y si el pool cerrara la conexión a mitad lo perderíamos.
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: directUrl, max: 1, idleTimeoutMillis: 0 }),
  });
  try {
    const repository = new TenantMigrationRepository(db);
    const reports = await runTenantMigrations(
      repository,
      new TenantMigrator(repository, directUrl, runPrismaDeploy, { log: console.log }),
    );
    if (reports.length === 0) {
      console.log('No hay colegios para migrar.');
      return;
    }
    console.log(formatMigrationReport(reports).join('\n'));
    if (hasFailures(reports)) process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Su mensaje ya está en español y sin datos de conexión; no hay que recortarlo.
  if (error instanceof InvalidTenantMigrationError) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }
  // Sin la URL de conexión: el error puede repetirla con la contraseña.
  console.error(summarizeMigrationError(error));
  process.exitCode = 1;
});
