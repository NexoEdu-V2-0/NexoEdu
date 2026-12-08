/**
 * Configuración del CLI de Prisma (generate, migrate).
 *
 * El CLI usa DIRECT_URL: una conexión "de verdad" que dura toda la migración.
 * En Supabase es el "Session pooler" (puerto 5432). La API en ejecución usa
 * DATABASE_URL (pooler de transacciones) desde PrismaService.
 * En un PostgreSQL propio (por ejemplo, el de la Alcaldía) ambas pueden ser iguales.
 */
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // `prisma generate` no se conecta a la base, por eso se tolera que falte en el build.
    url: process.env.DIRECT_URL ?? '',
  },
});
