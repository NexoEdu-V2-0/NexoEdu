/**
 * Prueba 2 (concurrencia): 500 consultas en paralelo, alternando alpha y beta,
 * y contamos cuántas respuestas traen datos del otro colegio (esperado: 0).
 * También capturamos el SQL que genera Prisma para confirmar que sale
 * calificado con el schema ("tenant_spike_alpha"."students").
 *
 * Se corre dos veces: una con el pooler de transacciones (6543) y otra con el
 * de sesión (5432). Requiere haber corrido migrate.ts e isolation.ts antes.
 *
 * Uso: SPIKE_DATABASE_URL=... pnpm exec tsx spikes/prisma-dynamic-schema/concurrency.ts
 */
import { check, createLoggingTenantClient, requireEnv } from './lib';

const TOTAL_QUERIES = 500;

async function main(): Promise<void> {
  const url = requireEnv('SPIKE_DATABASE_URL');
  const clients = {
    tenant_spike_alpha: createLoggingTenantClient(url, 'tenant_spike_alpha'),
    tenant_spike_beta: createLoggingTenantClient(url, 'tenant_spike_beta'),
  };
  const expected = { tenant_spike_alpha: 'Ana (alpha)', tenant_spike_beta: 'Beto (beta)' };

  // Guardamos un ejemplo de SQL por cliente para el reporte.
  const sampleSql: Record<string, string> = {};
  for (const [schema, client] of Object.entries(clients)) {
    client.$on('query', (event) => {
      sampleSql[schema] ??= event.query;
    });
  }

  try {
    const started = Date.now();
    const results = await Promise.all(
      Array.from({ length: TOTAL_QUERIES }, async (_, i) => {
        const schema = i % 2 === 0 ? 'tenant_spike_alpha' : 'tenant_spike_beta';
        const rows = await clients[schema].student.findMany();
        // Una respuesta "mezclada" es cualquiera que no sea exactamente el
        // estudiante de ese colegio.
        const mixed = rows.length !== 1 || rows[0].name !== expected[schema];
        return mixed;
      }),
    );
    const elapsedMs = Date.now() - started;
    const mixedCount = results.filter(Boolean).length;

    check(
      `${TOTAL_QUERIES} consultas sin respuestas mezcladas`,
      mixedCount === 0,
      `mezcladas: ${mixedCount}, ${elapsedMs} ms`,
    );
    for (const schema of Object.keys(clients)) {
      const sql = sampleSql[schema] ?? '';
      check(`SQL calificado con "${schema}"`, sql.includes(`"${schema}"."students"`), sql);
    }
  } finally {
    await Promise.all(Object.values(clients).map((client) => client.$disconnect()));
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
