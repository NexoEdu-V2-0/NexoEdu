/**
 * Crea una migración tenant ya envuelta en el bloque `DO` (ADR 0015):
 * `pnpm --filter api db:migrate:tenant:new <nombre>`.
 *
 * Corre `prisma migrate dev --create-only` contra el schema de desarrollo
 * (`tenant_000000000000`), y a la migración que Prisma genera le quita el
 * `CREATE SCHEMA IF NOT EXISTS "public"` y la envuelve en el `DO`. Así nadie
 * tiene que escribir el bloque a mano.
 */
import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { wrapInDoBlock } from '../src/tenant-platform/migrations/tenant-migration.rules';

const API_ROOT = path.resolve(__dirname, '..');
const MIGRATIONS_DIR = path.join(API_ROOT, 'prisma/tenant/migrations');

/** Nombres de las carpetas de migraciones que hay ahora mismo. */
function listMigrationNames(): string[] {
  return readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

function main(): void {
  const name = process.argv[2];
  if (!name || !/^[a-z0-9_]+$/.test(name)) {
    console.error('Uso: pnpm --filter api db:migrate:tenant:new <nombre>');
    console.error('El nombre va en minúsculas, con números y guion bajo (ej. add_student_phone).');
    process.exitCode = 1;
    return;
  }

  const before = new Set(listMigrationNames());
  // Mismo Node que corre el script y sin `pnpm`, como en TenantMigrator (en Windows pnpm es un .cmd).
  const prismaCli = createRequire(__filename).resolve('prisma/build/index.js');
  execFileSync(
    process.execPath,
    [
      prismaCli,
      'migrate',
      'dev',
      '--create-only',
      '--name',
      name,
      '--config',
      'prisma.tenant.config.ts',
    ],
    { cwd: API_ROOT, stdio: 'inherit' },
  );

  // Prisma no dice cuál carpeta creó; es la que no existía antes.
  const created = listMigrationNames().filter((entry) => !before.has(entry));
  if (created.length === 0) {
    console.error(
      'Prisma no creó ninguna migración: el schema ya está al día con las migraciones.',
    );
    process.exitCode = 1;
    return;
  }

  for (const folder of created) {
    // Prisma siempre deja un migration.sql en la carpeta nueva. No revisamos
    // antes si existe: si faltara, readFileSync lanza y el error se ve igual.
    const file = path.join(MIGRATIONS_DIR, folder, 'migration.sql');
    writeFileSync(file, wrapInDoBlock(readFileSync(file, 'utf8')));
    console.log(
      `\nMigración creada y envuelta en DO: prisma/tenant/migrations/${folder}/migration.sql`,
    );
  }
  console.log('Revísala antes de subirla:');
  console.log('  - un SELECT suelto se cambia por PERFORM;');
  console.log('  - agregar un valor a un enum y usarlo van en dos migraciones;');
  console.log(
    '  - CREATE INDEX CONCURRENTLY va solo, sin DO, con "-- no-transaction: <motivo>" arriba.',
  );
}

main();
