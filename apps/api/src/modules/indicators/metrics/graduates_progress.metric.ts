import { MetricKey } from '@nexoedu/shared';
import type { TenantPrismaClient } from '../../../tenant-platform/tenant-prisma.factory';
import { tenantSql } from '../../../tenant-platform/tenant-sql';
import type { MetricRow } from '../metrics.rules';
import { toMetricRows, type MetricContext, type QueryRow } from './metric-context';

/**
 * Avance de la campaña Graduados sobre la promoción del año
 * (docs/indicators/graduates_progress.md). La promoción incluye a quienes ya se
 * graduaron este año, para que el número no caiga a cero el día del grado.
 * @param db Cliente del colegio.
 * @param schemaName Schema del colegio.
 * @param context Día que se calcula.
 * @returns las tres etapas en total, por grupo y por localidad.
 */
export async function graduatesProgress(
  db: TenantPrismaClient,
  schemaName: string,
  { metricDate }: MetricContext,
): Promise<MetricRow[]> {
  const schema = tenantSql(schemaName);
  const rows = await db.$queryRaw<QueryRow[]>`
    WITH cohort AS (
      SELECT s.id,
             COALESCE(s.group_name, 'unknown') AS grp,
             s.locality_id::text AS locality
      FROM ${schema}.students s
      WHERE s.ready_to_graduate = true
        AND (
          (s.status::text = 'ACTIVE' AND s.grade_code = '11')
          OR (s.status::text = 'ALUMNI'
              AND EXTRACT(YEAR FROM s.graduated_at AT TIME ZONE 'America/Bogota')
                  = EXTRACT(YEAR FROM ${metricDate}::date))
        )
    ),
    tagged AS (
      SELECT c.grp, c.locality, e.status::text AS enrollment_status
      FROM cohort c
      LEFT JOIN ${schema}.campaign_enrollments e
        ON e.student_id = c.id
       AND e.campaign_origin::text = 'INSTITUTIONAL'
       AND e.campaign_id = (SELECT id FROM ${schema}.campaigns WHERE system_key = 'GRADUATES')
    ),
    stages AS (
      SELECT 'eligible' AS category, grp, locality FROM tagged
      UNION ALL
      SELECT 'enrolled', grp, locality FROM tagged WHERE enrollment_status IS NOT NULL
      UNION ALL
      SELECT 'updated', grp, locality FROM tagged WHERE enrollment_status = 'UPDATED'
    )
    SELECT category, 'all' AS "dimensionKey", 'all' AS "dimensionValue", COUNT(*)::int AS value
    FROM stages GROUP BY category
    UNION ALL
    SELECT category, 'group', grp, COUNT(*)::int FROM stages GROUP BY category, grp
    UNION ALL
    SELECT category, 'locality', locality, COUNT(*)::int FROM stages GROUP BY category, locality
  `;
  return toMetricRows(MetricKey.GRADUATES_PROGRESS, rows);
}
