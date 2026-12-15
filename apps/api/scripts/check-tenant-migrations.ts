/**
 * Revisa que toda migración tenant vaya dentro del bloque `DO` (ADR 0015):
 * `pnpm --filter api db:check:tenant-migrations`.
 *
 * No necesita base de datos, así que corre en el CI antes que todo lo demás.
 * Sale con código 1 si alguna migración no cumple. `tenant_init` está exenta
 * porque ya estaba mergeada cuando se aprobó el ADR.
 */
import { readTenantMigrations } from '../src/tenant-platform/migrations/tenant-migrator';
import { findInvalidMigrations } from '../src/tenant-platform/migrations/tenant-migration.rules';

const invalid = findInvalidMigrations(readTenantMigrations());

if (invalid.length === 0) {
  console.log('Todas las migraciones tenant cumplen el ADR 0015.');
} else {
  console.error('Estas migraciones tenant no van dentro de DO $migration$ ni tienen la marca');
  console.error('"-- no-transaction: <motivo>" en la primera línea:');
  for (const name of invalid) console.error(`  - ${name}`);
  console.error('Créalas con: pnpm --filter api db:migrate:tenant:new <nombre>');
  process.exitCode = 1;
}
