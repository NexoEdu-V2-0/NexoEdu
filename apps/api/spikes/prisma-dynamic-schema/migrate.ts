/**
 * Prueba 3 (migraciones): aplica las migraciones del spike a cada schema de
 * prueba con `prisma migrate deploy` y la URL con `?schema=<schema>`, y luego
 * revisa que cada schema tenga su propia tabla `_prisma_migrations`.
 *
 * Se corre primero porque crea las tablas que usan las otras pruebas.
 *
 * Uso: SPIKE_DIRECT_URL=... pnpm exec tsx spikes/prisma-dynamic-schema/migrate.ts
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { SPIKE_SCHEMAS, check, createCoreClient, requireEnv } from './lib';

const CONFIG = path.join(__dirname, 'prisma.config.ts');
// Llamamos al CLI de Prisma con el mismo Node que corre este script. Si
// llamáramos a `pnpm` directo, en Windows falla (allá el ejecutable es pnpm.cmd).
const PRISMA_CLI = require.resolve('prisma/build/index.js');

/**
 * Agrega `schema=<schema>` a una URL de Postgres respetando los parámetros
 * que ya traiga (Supabase suele traer `?sslmode=require`).
 */
function withSchema(url: string, schema: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set('schema', schema);
  return parsed.toString();
}

/** Corre `prisma migrate deploy` contra un schema y devuelve lo que imprimió. */
function migrateDeploy(directUrl: string, schema: string): string {
  return execFileSync(process.execPath, [PRISMA_CLI, 'migrate', 'deploy', '--config', CONFIG], {
    env: { ...process.env, SPIKE_MIGRATE_URL: withSchema(directUrl, schema) },
    encoding: 'utf8',
  });
}

async function main(): Promise<void> {
  // Las migraciones siempre por conexión de sesión o directa, nunca por el
  // pooler de transacciones (migrate usa locks de sesión).
  const directUrl = requireEnv('SPIKE_DIRECT_URL');

  for (const schema of SPIKE_SCHEMAS) {
    const first = migrateDeploy(directUrl, schema);
    check(`${schema}: primera ejecución aplica la migración`, first.includes('spike_init'));
    const second = migrateDeploy(directUrl, schema);
    check(`${schema}: segunda ejecución no aplica nada`, /No pending migrations/i.test(second));
  }

  // Para revisar el catálogo usamos el cliente de public con $queryRaw y
  // plantilla etiquetada, igual que haría la API (sin agregar la librería pg).
  const core = createCoreClient(directUrl);
  try {
    const rows = await core.$queryRaw<{ table_schema: string }[]>`
      SELECT table_schema FROM information_schema.tables
       WHERE table_name = '_prisma_migrations'`;
    const schemas = rows.map((row) => row.table_schema);
    for (const schema of SPIKE_SCHEMAS) {
      check(`${schema}: tiene su propia _prisma_migrations`, schemas.includes(schema));
    }
    const studentsInPublic = await core.$queryRaw<unknown[]>`
      SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'students'`;
    check('public no recibió la tabla students', studentsInPublic.length === 0);
  } finally {
    await core.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
