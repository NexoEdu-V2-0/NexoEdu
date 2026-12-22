import { MetricKey } from '@nexoedu/shared';
import type { TenantPrismaClient } from '../../../tenant-platform/tenant-prisma.factory';
import { tenantSql } from '../../../tenant-platform/tenant-sql';
import type { MetricRow } from '../metrics.rules';
import { toMetricRows, type QueryRow } from './metric-context';

/**
 * Registros del colegio por estado, incluidos los inactivos
 * (docs/indicators/students_by_status.md).
 * @param db Cliente del colegio.
 * @param schemaName Schema del colegio.
 * @returns el total de cada estado y los cortes por localidad y barrio.
 */
export async function studentsByStatus(
  db: TenantPrismaClient,
  schemaName: string,
): Promise<MetricRow[]> {
  const rows = await db.$queryRaw<QueryRow[]>`
    WITH base AS (
      SELECT status::text AS category,
             locality_id::text AS locality,
             neighborhood_id::text AS neighborhood
      FROM ${tenantSql(schemaName)}.students
    )
    SELECT category, 'all' AS "dimensionKey", 'all' AS "dimensionValue", COUNT(*)::int AS value
    FROM base GROUP BY category
    UNION ALL
    SELECT category, 'locality', locality, COUNT(*)::int FROM base GROUP BY category, locality
    UNION ALL
    SELECT category, 'neighborhood', neighborhood, COUNT(*)::int
    FROM base GROUP BY category, neighborhood
  `;
  return toMetricRows(MetricKey.STUDENTS_BY_STATUS, rows);
}
