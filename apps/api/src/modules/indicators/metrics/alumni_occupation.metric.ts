import { MetricKey } from '@nexoedu/shared';
import type { TenantPrismaClient } from '../../../tenant-platform/tenant-prisma.factory';
import { tenantSql } from '../../../tenant-platform/tenant-sql';
import type { MetricRow } from '../metrics.rules';
import { toMetricRows, type QueryRow } from './metric-context';

/**
 * Ocupación de los egresados (docs/indicators/alumni_occupation.md). Quien no ha
 * respondido cuenta como `UNKNOWN`.
 * @param db Cliente del colegio.
 * @param schemaName Schema del colegio.
 * @returns el total de cada ocupación y los cortes por año de grado, localidad y barrio.
 */
export async function alumniOccupation(
  db: TenantPrismaClient,
  schemaName: string,
): Promise<MetricRow[]> {
  const rows = await db.$queryRaw<QueryRow[]>`
    WITH base AS (
      SELECT COALESCE(occupation_status::text, 'UNKNOWN') AS category,
             COALESCE(EXTRACT(YEAR FROM graduated_at AT TIME ZONE 'America/Bogota')::int::text,
                      'unknown') AS graduation_year,
             locality_id::text AS locality,
             neighborhood_id::text AS neighborhood
      FROM ${tenantSql(schemaName)}.students
      WHERE status::text = 'ALUMNI'
    )
    SELECT category, 'all' AS "dimensionKey", 'all' AS "dimensionValue", COUNT(*)::int AS value
    FROM base GROUP BY category
    UNION ALL
    SELECT category, 'graduation_year', graduation_year, COUNT(*)::int
    FROM base GROUP BY category, graduation_year
    UNION ALL
    SELECT category, 'locality', locality, COUNT(*)::int FROM base GROUP BY category, locality
    UNION ALL
    SELECT category, 'neighborhood', neighborhood, COUNT(*)::int
    FROM base GROUP BY category, neighborhood
  `;
  return toMetricRows(MetricKey.ALUMNI_OCCUPATION, rows);
}
