/**
 * Medición: memoria del proceso y conexiones abiertas con 20 clientes de
 * colegio a la vez (max=2 por cliente), como si la caché de la API tuviera 20
 * colegios cargados. Sirve para elegir TENANT_CLIENT_CACHE_SIZE y
 * TENANT_DB_POOL_MAX.
 *
 * Los 20 clientes apuntan a los dos schemas de prueba (10 y 10): para medir
 * memoria y conexiones da igual, porque cada cliente es independiente.
 *
 * Uso: SPIKE_DATABASE_URL=... pnpm exec tsx spikes/prisma-dynamic-schema/memory.ts
 */
import { SPIKE_SCHEMAS, createCoreClient, createTenantClient, requireEnv } from './lib';

const CLIENTS = 20;
const POOL_MAX = 2;

/** Memoria residente del proceso en MB, redondeada. */
function rssMb(): number {
  return Math.round(process.memoryUsage().rss / 1024 / 1024);
}

/** Cuenta las conexiones abiertas a esta base según Postgres. */
async function countConnections(url: string): Promise<number> {
  const core = createCoreClient(url);
  try {
    const rows = await core.$queryRaw<{ total: bigint }[]>`
      SELECT count(*) AS total FROM pg_stat_activity WHERE datname = current_database()`;
    // Restamos la conexión de esta misma consulta.
    return Number(rows[0].total) - 1;
  } finally {
    await core.$disconnect();
  }
}

async function main(): Promise<void> {
  const url = requireEnv('SPIKE_DATABASE_URL');
  const before = { rss: rssMb(), connections: await countConnections(url) };

  const clients = Array.from({ length: CLIENTS }, (_, i) =>
    createTenantClient(url, SPIKE_SCHEMAS[i % SPIKE_SCHEMAS.length], { max: POOL_MAX }),
  );
  // Dos consultas en paralelo por cliente para que cada pool abra sus 2 conexiones.
  await Promise.all(clients.flatMap((client) => [client.student.count(), client.student.count()]));

  const after = { rss: rssMb(), connections: await countConnections(url) };
  await Promise.all(clients.map((client) => client.$disconnect()));
  // Postgres tarda un momento en cerrar los procesos de las conexiones.
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const closed = await countConnections(url);

  console.log(`Clientes: ${CLIENTS}, max por cliente: ${POOL_MAX}`);
  console.log(
    `Memoria (RSS): ${before.rss} MB -> ${after.rss} MB (+${after.rss - before.rss} MB, ~${((after.rss - before.rss) / CLIENTS).toFixed(1)} MB por cliente)`,
  );
  console.log(
    `Conexiones en Postgres: ${before.connections} -> ${after.connections} -> ${closed} tras $disconnect`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
