/**
 * Reglas puras de las métricas (HU-53): decisiones que no necesitan la base.
 * Las fórmulas de cada indicador están en docs/indicators/.
 */
import {
  CampaignStatus,
  MetricKey,
  OccupationStatus,
  ParticipationStage,
  StudentStatus,
} from '@nexoedu/shared';
import { bogotaToday } from '../campaigns/eligibility.rules';

/** Un número de un colegio con un solo corte, listo para guardar. */
export interface MetricRow {
  metricKey: MetricKey;
  category: string;
  dimensionKey: string;
  dimensionValue: string;
  value: number;
}

/** Cómo se eligen los colegios: todos (a mano) o solo los que no tienen el día (cron). */
export type MetricsRunMode = 'all' | 'missing';

/** Datos de una campaña para saber si todavía se mide. */
export interface CampaignPeriod {
  status: CampaignStatus;
  startsAt: Date;
  endsAt: Date | null;
  updatedAt: Date;
}

/**
 * Categorías que siempre llevan fila total. `campaign_participation` no está
 * porque no tiene fila `all`: cada fila es de una campaña.
 */
const TOTAL_CATEGORIES: [MetricKey, string[]][] = [
  [MetricKey.STUDENTS_TOTAL, ['all']],
  [MetricKey.STUDENTS_BY_STATUS, Object.values(StudentStatus)],
  [MetricKey.FRESHNESS_BY_LIGHT, ['GREEN', 'YELLOW', 'RED']],
  [MetricKey.GRADUATES_PROGRESS, Object.values(ParticipationStage)],
  [MetricKey.ALUMNI_OCCUPATION, [...Object.values(OccupationStatus), 'UNKNOWN']],
];

/**
 * Agrega en 0 las filas totales que la consulta no devolvió porque no había
 * nadie en esa categoría (regla 5 de docs/indicators/README.md).
 * @param rows Filas de todos los indicadores de un colegio.
 * @returns las mismas filas más los totales en cero que faltaban.
 */
export function addMissingTotals(rows: MetricRow[]): MetricRow[] {
  const present = new Set(
    rows
      .filter((row) => row.dimensionKey === 'all')
      .map((row) => `${row.metricKey}:${row.category}`),
  );
  const zeros = TOTAL_CATEGORIES.flatMap(([metricKey, categories]) =>
    categories
      .filter((category) => !present.has(`${metricKey}:${category}`))
      .map((category) => ({
        metricKey,
        category,
        dimensionKey: 'all',
        dimensionValue: 'all',
        value: 0,
      })),
  );
  return [...rows, ...zeros];
}

/**
 * Colegios que hay que calcular.
 * @param schools Colegios activos con su marca de agua.
 * @param date Día de Bogotá que se calcula, `YYYY-MM-DD`.
 * @param mode `all` los toma todos; `missing` salta los que ya tienen ese día.
 * @returns los colegios elegidos, en el mismo orden.
 */
export function selectSchools<T extends { lastMetricDate: string | null }>(
  schools: T[],
  date: string,
  mode: MetricsRunMode,
): T[] {
  return mode === 'all' ? schools : schools.filter((school) => school.lastMetricDate !== date);
}

/**
 * Fecha desde la que se buscan campañas cerradas (regla "Corte final"): el
 * último corte anterior al día o, si el colegio no tiene, el día antes.
 * @param lastCut Último corte anterior a `date`, `YYYY-MM-DD`, o `null`.
 * @param date Día que se calcula, `YYYY-MM-DD`.
 * @returns la fecha de referencia, `YYYY-MM-DD`.
 */
export function finalCutReference(lastCut: string | null, date: string): string {
  if (lastCut) return lastCut;
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

/**
 * Indica si una campaña entra en el cálculo: ya empezó, no es borrador y está
 * abierta o cerró desde la fecha de referencia.
 *
 * Una campaña cerrada a mano no guarda cuándo se cerró, así que se usa su
 * última edición (`updatedAt`) si fue antes del cierre programado. Sin esto,
 * una cerrada antes de tiempo se seguiría midiendo hasta su fecha de cierre.
 * @param campaign Estado y fechas de la campaña.
 * @param date Día que se calcula, `YYYY-MM-DD`.
 * @param reference Resultado de {@link finalCutReference}.
 * @returns `true` si hay que medirla.
 */
export function isCampaignMeasured(
  campaign: CampaignPeriod,
  date: string,
  reference: string,
): boolean {
  const { status, startsAt, endsAt, updatedAt } = campaign;
  if (status === CampaignStatus.DRAFT || bogotaToday(startsAt) > date) return false;
  const closedByHand = status === CampaignStatus.CLOSED && (!endsAt || updatedAt < endsAt);
  const closedAt = closedByHand ? updatedAt : endsAt;
  return !closedAt || bogotaToday(closedAt) >= reference;
}

/**
 * Texto de un error apto para el reporte y los logs. No se usa el mensaje
 * porque el de la base puede traer el SQL o datos de una persona.
 * @param error Lo que se haya lanzado.
 * @returns el código del error o, si no tiene, su tipo.
 */
export function describeMetricsError(error: unknown): string {
  if (!(error instanceof Error)) return 'Error desconocido';
  const { code } = error as { code?: unknown };
  return typeof code === 'string' ? `${error.name} (${code})` : error.name;
}
