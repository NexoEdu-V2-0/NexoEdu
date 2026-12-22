import { FRESHNESS_GREEN_MAX_DAYS, FRESHNESS_YELLOW_MAX_DAYS, MetricKey } from '@nexoedu/shared';
import type { TenantPrismaClient } from '../../../tenant-platform/tenant-prisma.factory';
import { tenantSql } from '../../../tenant-platform/tenant-sql';
import type { MetricRow } from '../metrics.rules';
import { toMetricRows, type MetricContext, type QueryRow } from './metric-context';

/**
 * Semáforo de vigencia (docs/indicators/freshness_by_light.md). Los límites de
 * días salen de las mismas constantes que usa `getFreshnessLight`.
 * @param db Cliente del colegio.
 * @param schemaName Schema del colegio.
 * @param context Día que se calcula.
 * @returns el total de cada color y los cortes por grado, localidad y barrio.
 */
export async function freshnessByLight(
  db: TenantPrismaClient,
  schemaName: string,
  { metricDate }: MetricContext,
): Promise<MetricRow[]> {
  // Restar dos date da días enteros; el timestamptz se pasa antes a fecha de Bogotá.
  const rows = await db.$queryRaw<QueryRow[]>`
    WITH base AS (
      SELECT CASE
               WHEN data_updated_at IS NULL THEN 'RED'
               WHEN ${metricDate}::date - (data_updated_at AT TIME ZONE 'America/Bogota')::date
                    <= ${FRESHNESS_GREEN_MAX_DAYS}::int THEN 'GREEN'
               WHEN ${metricDate}::date - (data_updated_at AT TIME ZONE 'America/Bogota')::date
                    <= ${FRESHNESS_YELLOW_MAX_DAYS}::int THEN 'YELLOW'
               ELSE 'RED'
             END AS category,
             CASE WHEN status::text = 'ALUMNI' THEN 'alumni' ELSE grade_code END AS grade,
             locality_id::text AS locality,
             neighborhood_id::text AS neighborhood
      FROM ${tenantSql(schemaName)}.students
      WHERE status::text IN ('ACTIVE', 'ALUMNI')
    )
    SELECT category, 'all' AS "dimensionKey", 'all' AS "dimensionValue", COUNT(*)::int AS value
    FROM base GROUP BY category
    UNION ALL
    SELECT category, 'grade', grade, COUNT(*)::int FROM base GROUP BY category, grade
    UNION ALL
    SELECT category, 'locality', locality, COUNT(*)::int FROM base GROUP BY category, locality
    UNION ALL
    SELECT category, 'neighborhood', neighborhood, COUNT(*)::int
    FROM base GROUP BY category, neighborhood
  `;
  return toMetricRows(MetricKey.FRESHNESS_BY_LIGHT, rows);
}
