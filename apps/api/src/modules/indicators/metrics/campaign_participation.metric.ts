import { CampaignOrigin, MetricKey, ParticipationStage } from '@nexoedu/shared';
import type { TenantPrismaClient } from '../../../tenant-platform/tenant-prisma.factory';
import { tenantSql } from '../../../tenant-platform/tenant-sql';
import { readCriteria } from '../../campaigns/campaigns.rules';
import { isCampaignMeasured, type MetricRow } from '../metrics.rules';
import { toMetricRows, type MetricContext, type QueryRow } from './metric-context';

/**
 * Elegibles, inscritos y actualizados de cada campaña que se mide ese día
 * (docs/indicators/campaign_participation.md). Graduados no entra: tiene su
 * propio indicador.
 * @param db Cliente del colegio.
 * @param schemaName Schema del colegio.
 * @param context Día, fecha de corte final, distritales que alcanzan al colegio
 *   y el conteo de elegibles.
 * @returns tres filas por campaña, aunque valgan 0; no hay fila `all`.
 */
export async function campaignParticipation(
  db: TenantPrismaClient,
  schemaName: string,
  context: MetricContext,
): Promise<MetricRow[]> {
  const institutional = await db.campaign.findMany({ where: { isSystemCampaign: false } });
  const campaigns = [
    ...institutional.map((campaign) => ({ origin: CampaignOrigin.INSTITUTIONAL, campaign })),
    ...context.districtCampaigns.map((campaign) => ({ origin: CampaignOrigin.DISTRICT, campaign })),
  ].filter(({ campaign }) =>
    isCampaignMeasured(campaign, context.metricDate, context.referenceDate),
  );

  const rows: QueryRow[] = [];
  for (const { origin, campaign } of campaigns) {
    const eligible = await context.countEligible(readCriteria(campaign));
    const [counts] = await db.$queryRaw<{ enrolled: number; updated: number }[]>`
      SELECT COUNT(*)::int AS enrolled,
             COUNT(*) FILTER (WHERE status::text = 'UPDATED')::int AS updated
      FROM ${tenantSql(schemaName)}.campaign_enrollments
      WHERE campaign_origin::text = ${origin} AND campaign_id = ${campaign.id}::uuid
    `;
    const values = { eligible, enrolled: counts!.enrolled, updated: counts!.updated };
    for (const category of Object.values(ParticipationStage)) {
      rows.push({
        category,
        dimensionKey: 'campaign',
        dimensionValue: campaign.id,
        value: values[category],
      });
    }
  }
  return toMetricRows(MetricKey.CAMPAIGN_PARTICIPATION, rows);
}
