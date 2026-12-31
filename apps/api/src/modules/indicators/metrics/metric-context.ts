import type { EligibilityCriteria, MetricKey } from '@nexoedu/shared';
import type { CampaignRow } from '../../campaigns/campaigns.rules';
import type { CampaignPeriod, MetricRow } from '../metrics.rules';

/** Columnas de criterios de una campaña, iguales en `public` y en el colegio. */
export type CriteriaColumns = Pick<
  CampaignRow,
  | 'criteriaGrades'
  | 'criteriaStatuses'
  | 'criteriaGenderCodes'
  | 'criteriaLocalityIds'
  | 'criteriaNeighborhoodIds'
  | 'criteriaMinAge'
  | 'criteriaMaxAge'
  | 'criteriaReadyToGraduate'
>;

/** Campaña distrital que alcanza al colegio. */
export type DistrictCampaignToMeasure = CriteriaColumns & CampaignPeriod & { id: string };

/** Lo que una métrica necesita saber del colegio y del día. */
export interface MetricContext {
  /** Día de Bogotá que se calcula, `YYYY-MM-DD`. */
  metricDate: string;
  tenantId: string;
  /** Desde cuándo cuentan las campañas cerradas (ver `finalCutReference`). */
  referenceDate: string;
  districtCampaigns: DistrictCampaignToMeasure[];
  countEligible: (criteria: EligibilityCriteria) => Promise<number>;
}

/** Fila como sale de las consultas, todavía sin el indicador. */
export type QueryRow = Omit<MetricRow, 'metricKey'>;

/** Le pone el indicador a las filas de una consulta. */
export function toMetricRows(metricKey: MetricKey, rows: QueryRow[]): MetricRow[] {
  return rows.map((row) => ({ metricKey, ...row }));
}
