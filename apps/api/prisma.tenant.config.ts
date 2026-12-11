/**
 * Configuración del CLI de Prisma para las tablas de cada colegio (schema `tenant_<hex>`).
 *
 * Igual que Core, usa DIRECT_URL (conexión de sesión, nunca el pooler de
 * transacciones). La diferencia es el `?schema=` de la URL, que dice a qué
 * colegio se le aplican las migraciones (ADR 0006):
 *   - El runner (`db:migrate:tenants`) y TenantMigrator llaman al CLI con un
 *     DIRECT_URL que ya trae `?schema=tenant_<hex>`.
 *   - Si la URL no trae schema (por ejemplo, tu `.env` local), se usa el schema
 *     de desarrollo `tenant_000000000000`. Así `db:migrate:tenant:dev` nunca
 *     termina creando tablas de colegio en `public` por accidente.
 */
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

/** Schema que usa `db:migrate:tenant:dev` en local para generar migraciones. */
const DEV_TENANT_SCHEMA = 'tenant_000000000000';

/** Devuelve DIRECT_URL con `?schema=`; si no lo trae, apunta al schema de desarrollo. */
function tenantMigrationUrl(): string {
  const directUrl = process.env.DIRECT_URL;
  // `prisma generate` no se conecta a la base, por eso se tolera que falte en el build.
  if (!directUrl) return '';
  const url = new URL(directUrl);
  if (!url.searchParams.has('schema')) url.searchParams.set('schema', DEV_TENANT_SCHEMA);
  return url.toString();
}

export default defineConfig({
  schema: 'prisma/tenant/schema.prisma',
  migrations: {
    path: 'prisma/tenant/migrations',
  },
  datasource: {
    url: tenantMigrationUrl(),
  },
});
