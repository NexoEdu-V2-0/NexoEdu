/**
 * Configuración del CLI de Prisma solo para el spike HU-70.
 *
 * Ojo: la URL sale de SPIKE_MIGRATE_URL y no de DIRECT_URL a propósito. El
 * script migrate.ts la arma por cada schema (`...?schema=tenant_spike_alpha`)
 * para probar si `prisma migrate deploy` respeta el parámetro en Prisma 7.
 */
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'schema.prisma',
  migrations: {
    path: 'migrations',
  },
  datasource: {
    // `prisma generate` no se conecta, por eso se tolera que falte.
    url: process.env.SPIKE_MIGRATE_URL ?? '',
  },
});
