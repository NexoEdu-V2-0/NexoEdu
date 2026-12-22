import { MetricKey } from '@nexoedu/shared';
import type { TenantPrismaClient } from '../../../tenant-platform/tenant-prisma.factory';
import { tenantSql } from '../../../tenant-platform/tenant-sql';
import type { MetricRow } from '../metrics.rules';
import { toMetricRows, type QueryRow } from './metric-context';

/**
 * Activos y egresados del colegio (docs/indicators/students_total.md).
 * @param db Cliente del colegio.
 * @param schemaName Schema del colegio.
 * @returns el total y los cortes por grado, género, localidad y barrio.
 */
export async function studentsTotal(
  db: TenantPrismaClient,
  schemaName: string,
): Promise<MetricRow[]> {
  const rows = await db.$queryRaw<QueryRow[]>`
    WITH base AS (
      SELECT CASE WHEN status::text = 'ALUMNI' THEN 'alumni' ELSE grade_code END AS grade,
             COALESCE(gender_code, 'unknown') AS gender,
             locality_id::text AS locality,
             neighborhood_id::text AS neighborhood
      FROM ${tenantSql(schemaName)}.students
      WHERE status::text IN ('ACTIVE', 'ALUMNI')
    )
    SELECT 'all' AS category, 'all' AS "dimensionKey", 'all' AS "dimensionValue",
           COUNT(*)::int AS value
    FROM base
    UNION ALL
    SELECT 'all', 'grade', grade, COUNT(*)::int FROM base GROUP BY grade
    UNION ALL
    SELECT 'all', 'gender', gender, COUNT(*)::int FROM base GROUP BY gender
    UNION ALL
    SELECT 'all', 'locality', locality, COUNT(*)::int FROM base GROUP BY locality
    UNION ALL
    SELECT 'all', 'neighborhood', neighborhood, COUNT(*)::int FROM base GROUP BY neighborhood
  `;
  return toMetricRows(MetricKey.STUDENTS_TOTAL, rows);
}
