/**
 * Utilidades compartidas por los scripts del spike HU-70.
 * Nada de esto se importa desde src/: es código de prueba que se borra o se
 * queda como referencia, pero no entra a la API.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client';

/** Los dos "colegios" de prueba. Se borran con cleanup.ts al terminar. */
export const SPIKE_SCHEMAS = ['tenant_spike_alpha', 'tenant_spike_beta'] as const;

/** Nombre de un schema de prueba del spike. */
export type SpikeSchema = (typeof SPIKE_SCHEMAS)[number];

/**
 * Lee una variable de entorno obligatoria.
 * @param name nombre de la variable.
 * @returns su valor.
 * @throws Error si no está definida, para no correr contra una base equivocada.
 */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Falta la variable ${name}. Mira el README del spike.`);
  }
  return value;
}

/**
 * Crea un cliente del spike que solo consulta el schema indicado.
 * Es la hipótesis que estamos probando: el mismo cliente generado, con un
 * adaptador PrismaPg distinto por schema.
 * @param connectionString URL de Postgres (directa, pooler de sesión o de transacciones).
 * @param schema schema del colegio, por ejemplo `tenant_spike_alpha`.
 * @param options `max` conexiones del pool.
 * @returns un PrismaClient atado a ese schema.
 */
export function createTenantClient(
  connectionString: string,
  schema: string,
  options: { max?: number } = {},
): PrismaClient {
  const adapter = new PrismaPg({ connectionString, max: options.max ?? 2 }, { schema });
  return new PrismaClient({ adapter });
}

/**
 * Igual que createTenantClient, pero emite cada consulta como evento para
 * poder ver el SQL que genera Prisma (prueba 2).
 * @param connectionString URL de Postgres.
 * @param schema schema del colegio.
 * @returns un PrismaClient atado a ese schema que acepta `$on('query', ...)`.
 */
export function createLoggingTenantClient(connectionString: string, schema: string) {
  const adapter = new PrismaPg({ connectionString, max: 2 }, { schema });
  return new PrismaClient({ adapter, log: [{ emit: 'event', level: 'query' }] });
}

/**
 * Crea un cliente que apunta a `public`, como lo haría CorePrismaService.
 * Sirve para comprobar que el Core no ve las tablas de los colegios.
 * @param connectionString URL de Postgres.
 * @returns un PrismaClient sin schema explícito.
 */
export function createCoreClient(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 2 }) });
}

/**
 * Imprime una línea de resultado con OK o FALLA y marca el proceso como
 * fallido si la condición no se cumple (así el script sale con código 1).
 * @param label qué se comprobó.
 * @param passed si se cumplió.
 * @param detail dato extra para el reporte.
 */
export function check(label: string, passed: boolean, detail = ''): void {
  console.log(`${passed ? 'OK   ' : 'FALLA'} ${label}${detail ? ` (${detail})` : ''}`);
  if (!passed) process.exitCode = 1;
}
