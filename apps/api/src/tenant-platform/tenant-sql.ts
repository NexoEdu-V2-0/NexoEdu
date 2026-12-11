import { Prisma } from '../generated/tenant/client';
import { assertTenantSchemaName } from './migrations/tenant-migration.rules';

/**
 * Devuelve el nombre del schema de un colegio listo para ponerlo dentro de un
 * `$queryRaw` o `$executeRaw` con plantilla etiquetada:
 *
 * ```ts
 * await db.$queryRaw`SELECT count(*) FROM ${tenantSql(schemaName)}.students`;
 * ```
 *
 * Es la única forma permitida de meter un schema en SQL crudo (AGENTS §12).
 * Ojo: un identificador no se puede pasar como parámetro ($1), por eso va como
 * texto crudo; lo que lo hace seguro es que antes se valida con la regex, y con
 * ella no puede traer comillas, puntos ni espacios.
 * @param schemaName schema del colegio (`tenant_` + 12 hex).
 * @returns el identificador entre comillas dobles.
 * @throws Error si el nombre no cumple `^tenant_[0-9a-f]{12}$`.
 */
export function tenantSql(schemaName: string): Prisma.Sql {
  assertTenantSchemaName(schemaName);
  return Prisma.raw(`"${schemaName}"`);
}
