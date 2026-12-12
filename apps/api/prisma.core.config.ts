/**
 * Configuración del CLI de Prisma para el schema `public` (Core): generate y migrate.
 *
 * El CLI usa DIRECT_URL: una conexión "de verdad" que dura toda la migración.
 * En Supabase es el "Session pooler" (puerto 5432). La API en ejecución usa
 * DATABASE_URL (pooler de transacciones) desde CorePrismaService.
 * En un PostgreSQL propio (por ejemplo, el de la Alcaldía) ambas pueden ser iguales.
 *
 * En S1 llega prisma.tenant.config.ts para las tablas de cada colegio.
 */
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/core/schema.prisma',
  migrations: {
    path: 'prisma/core/migrations',
  },
  datasource: {
    // `prisma generate` no se conecta a la base, por eso se tolera que falte en el build.
    url: process.env.DIRECT_URL ?? '',
  },
});
