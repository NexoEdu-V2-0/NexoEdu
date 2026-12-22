/**
 * Reglas puras de los tableros (HU-53): rango de fechas, conteos pequeños y
 * forma de la respuesta a partir de las filas guardadas. Qué significa cada
 * número está en docs/indicators/.
 */
import { BadRequestException } from '@nestjs/common';
import {
  CampaignStatus,
  ErrorCode,
  INDICATORS_DEFAULT_RANGE_DAYS,
  INDICATORS_MAX_RANGE_DAYS,
  MetricKey,
  OccupationStatus,
  ParticipationStage,
  SMALL_COUNT_LABEL,
  StudentStatus,
  type CampaignParticipationItem,
  type CategoryBreakdownItem,
  type CategoryPoint,
  type CountBreakdownItem,
  type FreshnessLight,
  type IndicatorsQuery,
  type MaskedCount,
  type OccupationCategory,
  type SchoolComparisonRow,
} from '@nexoedu/shared';
import type { CampaignSummary } from '../campaigns/campaigns.service';
import type { MetricRow } from './metrics.rules';

/** Una fila guardada, con su fecha de corte en `YYYY-MM-DD`. */
export type MetricPoint = Omit<MetricRow, 'metricKey'> & { date: string; metricKey: string };

/** Fila de un colegio, para la tabla de comparación. */
export type SchoolMetricPoint = MetricPoint & { tenantId: string };

/** Colegio de la tabla de comparación, con su último corte dentro del rango. */
export interface ComparedSchool {
  tenantId: string;
  name: string;
  locality: { id: number; name: string };
  lastMetricDate: string;
}

/** Cómo sale un conteo: tal cual para el colegio, oculto si es pequeño para el distrito. */
export type ShowCount<N> = (count: number) => N;

/** El admin del colegio ya ve a sus estudiantes, así que recibe el número real. */
export const exactCount: ShowCount<number> = (count) => count;

/**
 * Regla de conteos pequeños (Ley 1581): de 1 a 4 no se muestra el número.
 * @param count conteo real.
 * @returns el mismo número o `'LT5'`.
 */
export const maskCount: ShowCount<MaskedCount> = (count) =>
  count >= 1 && count <= 4 ? SMALL_COUNT_LABEL : count;

const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;
const dayText = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/**
 * Completa y valida el rango pedido. Ambas fechas van incluidas.
 * @param query `from` y `to` opcionales, ya con formato `YYYY-MM-DD`.
 * @param today hoy en Bogotá.
 * @returns el rango con las dos fechas.
 * @throws BadRequestException (400 `VALIDATION_FAILED`) si `from` es posterior
 *   a `to` o el rango pasa de 366 días.
 */
export function resolveRange(query: IndicatorsQuery, today: string): { from: string; to: string } {
  const to = query.to ?? today;
  const from = query.from ?? dayText(dayNumber(to) - (INDICATORS_DEFAULT_RANGE_DAYS - 1));
  const days = dayNumber(to) - dayNumber(from) + 1;
  if (days < 1 || days > INDICATORS_MAX_RANGE_DAYS) {
    const message =
      days < 1
        ? '`from` no puede ser posterior a `to`.'
        : `El rango no puede pasar de ${INDICATORS_MAX_RANGE_DAYS} días.`;
    throw new BadRequestException({
      code: ErrorCode.VALIDATION_FAILED,
      message,
      details: [{ field: 'from', message }],
    });
  }
  return { from, to };
}

/** Fechas con datos, de la más vieja a la más nueva. */
export function cutDates(rows: { date: string }[]): string[] {
  return [...new Set(rows.map((row) => row.date))].sort();
}

/** `numeric` para que el grado `'2'` vaya antes que el `'10'`. */
const byValue = (a: { value: string }, b: { value: string }) =>
  a.value.localeCompare(b.value, 'es', { numeric: true });

/** Un objeto con todas las categorías; las que no tienen fila van en 0. */
function countsOf<C extends string, N>(
  rows: MetricPoint[],
  categories: readonly C[],
  show: ShowCount<N>,
): Record<C, N> {
  const found = new Map(rows.map((row) => [row.category, row.value]));
  return Object.fromEntries(
    categories.map((category) => [category, show(found.get(category) ?? 0)]),
  ) as Record<C, N>;
}

/** Desglose de un corte: solo los valores con alguien, ordenados. */
function breakdown<C extends string, N>(
  rows: MetricPoint[],
  categories: readonly C[],
  show: ShowCount<N>,
): CategoryBreakdownItem<C, N>[] {
  const groups = new Map<string, MetricPoint[]>();
  for (const row of rows.filter((item) => item.value > 0)) {
    groups.set(row.dimensionValue, [...(groups.get(row.dimensionValue) ?? []), row]);
  }
  return [...groups]
    .map(([value, items]) => ({ value, counts: countsOf(items, categories, show) }))
    .sort(byValue);
}

/** Lo que se necesita para armar los bloques de un tablero. */
export interface BlocksInput<N> {
  /** Filas totales de todo el rango (`all`, o `locality` si se filtra). */
  totals: MetricPoint[];
  /** Todas las filas del último corte. */
  cut: MetricPoint[];
  /** Fechas con datos en el rango, en orden. */
  dates: string[];
  show: ShowCount<N>;
  /**
   * Con filtro de localidad: sus barrios. Los desgloses que no existen por
   * localidad quedan vacíos.
   */
  neighborhoodIds: Set<string> | null;
}

const ALL = ['all'] as const;
const LIGHTS: readonly FreshnessLight[] = ['GREEN', 'YELLOW', 'RED'];
const STATUSES: readonly StudentStatus[] = Object.values(StudentStatus);
const STAGES: readonly ParticipationStage[] = Object.values(ParticipationStage);
const OCCUPATIONS: readonly OccupationCategory[] = [...Object.values(OccupationStatus), 'UNKNOWN'];

/**
 * Arma los cinco bloques de estudiantes. `latest` y los desgloses salen del
 * último corte; `series`, de las filas totales de cada fecha.
 * @returns los bloques; sin datos quedan en 0 y vacíos.
 */
export function buildBlocks<N>({ totals, cut, dates, show, neighborhoodIds }: BlocksInput<N>) {
  const lastDate = dates.at(-1);
  function metric<C extends string>(metricKey: MetricKey, categories: readonly C[]) {
    const own = totals.filter((row) => row.metricKey === metricKey);
    const at = (date: string | undefined) =>
      countsOf(
        own.filter((row) => row.date === date),
        categories,
        show,
      );
    const series: CategoryPoint<C, N>[] = dates.map((date) => ({ date, counts: at(date) }));
    const by = (dimensionKey: string) => {
      if (neighborhoodIds && dimensionKey !== 'neighborhood') return [];
      const rows = cut.filter(
        (row) =>
          row.metricKey === metricKey &&
          row.dimensionKey === dimensionKey &&
          (!neighborhoodIds || neighborhoodIds.has(row.dimensionValue)),
      );
      return breakdown(rows, categories, show);
    };
    return { latest: at(lastDate), series, by };
  }

  const total = metric(MetricKey.STUDENTS_TOTAL, ALL);
  const status = metric(MetricKey.STUDENTS_BY_STATUS, STATUSES);
  const freshness = metric(MetricKey.FRESHNESS_BY_LIGHT, LIGHTS);
  const graduates = metric(MetricKey.GRADUATES_PROGRESS, STAGES);
  const occupation = metric(MetricKey.ALUMNI_OCCUPATION, OCCUPATIONS);
  // Estudiantes no tiene categorías: se entrega el número suelto.
  const plain = (dimensionKey: string): CountBreakdownItem<N>[] =>
    total.by(dimensionKey).map(({ value, counts }) => ({ value, count: counts.all }));

  const blocks = {
    studentsTotal: {
      latest: total.latest.all,
      series: total.series.map(({ date, counts }) => ({ date, value: counts.all })),
      byGrade: plain('grade'),
      byGender: plain('gender'),
      byLocality: plain('locality'),
      byNeighborhood: plain('neighborhood'),
    },
    studentsByStatus: {
      latest: status.latest,
      series: status.series,
      byLocality: status.by('locality'),
      byNeighborhood: status.by('neighborhood'),
    },
    freshness: {
      latest: freshness.latest,
      series: freshness.series,
      byGrade: freshness.by('grade'),
      byLocality: freshness.by('locality'),
      byNeighborhood: freshness.by('neighborhood'),
    },
    graduates: {
      latest: graduates.latest,
      series: graduates.series,
      byLocality: graduates.by('locality'),
    },
    alumniOccupation: {
      latest: occupation.latest,
      series: occupation.series,
      byGraduationYear: occupation.by('graduation_year'),
      byLocality: occupation.by('locality'),
      byNeighborhood: occupation.by('neighborhood'),
    },
  };
  // Va aparte: solo lo publica el tablero del colegio, los grupos no se comparan.
  return { blocks, graduatesByGroup: graduates.by('group') };
}

/** Ids de las campañas que tienen filas. */
export function campaignIds(rows: MetricPoint[]): string[] {
  const own = rows.filter((row) => row.metricKey === MetricKey.CAMPAIGN_PARTICIPATION);
  return [...new Set(own.map((row) => row.dimensionValue))];
}

/**
 * Una entrada por campaña con filas en el rango. Cada una tiene su propio último
 * corte, porque las cerradas dejan de calcularse.
 * @param rows filas del rango; las de otros indicadores se ignoran.
 * @param summaries datos de las campañas; sin ellos la campaña no sale.
 * @param now instante actual, para saber si sigue abierta.
 * @param show cómo sale cada conteo.
 * @returns las campañas ordenadas por fecha de cierre.
 */
export function buildCampaigns<N>(
  rows: MetricPoint[],
  summaries: CampaignSummary[],
  now: Date,
  show: ShowCount<N>,
): CampaignParticipationItem<N>[] {
  const items = summaries.flatMap((summary) => {
    const own = rows.filter(
      (row) =>
        row.metricKey === MetricKey.CAMPAIGN_PARTICIPATION && row.dimensionValue === summary.id,
    );
    const series = cutDates(own).map((date) => ({
      date,
      counts: countsOf(
        own.filter((row) => row.date === date),
        STAGES,
        show,
      ),
    }));
    const last = series.at(-1);
    // Graduados no tiene cierre y tiene su propio bloque.
    if (!last || !summary.endsAt) return [];
    return [
      {
        campaignId: summary.id,
        origin: summary.origin,
        title: summary.title,
        endsAt: summary.endsAt.toISOString(),
        active: summary.status === CampaignStatus.ACTIVE && summary.startsAt <= now,
        lastMetricDate: last.date,
        latest: last.counts,
        series,
      },
    ];
  });
  return items.sort(
    (a, b) => a.endsAt.localeCompare(b.endsAt) || a.campaignId.localeCompare(b.campaignId),
  );
}

/**
 * Arma la tabla "Comparación por colegio", siempre con los conteos pequeños ocultos.
 * @param schools colegios con datos en el rango.
 * @param totals filas `all` del último corte de cada colegio.
 * @param campaignRows filas de la campaña elegida en el rango (vacío sin filtro).
 * @returns una fila por colegio, en el mismo orden.
 */
export function buildSchoolRows(
  schools: ComparedSchool[],
  totals: SchoolMetricPoint[],
  campaignRows: SchoolMetricPoint[],
): SchoolComparisonRow[] {
  return schools.map((school) => {
    const own = totals.filter((row) => row.tenantId === school.tenantId);
    const of = (metricKey: MetricKey) => own.filter((row) => row.metricKey === metricKey);
    const campaign = campaignRows.filter((row) => row.tenantId === school.tenantId);
    // La campaña pudo cerrar antes del último corte del colegio: se toma su último valor.
    const campaignDate = cutDates(campaign).at(-1);
    return {
      ...school,
      studentsTotal: countsOf(of(MetricKey.STUDENTS_TOTAL), ALL, maskCount).all,
      alumni: countsOf(of(MetricKey.STUDENTS_BY_STATUS), STATUSES, maskCount).ALUMNI,
      freshness: countsOf(of(MetricKey.FRESHNESS_BY_LIGHT), LIGHTS, maskCount),
      graduates: countsOf(of(MetricKey.GRADUATES_PROGRESS), STAGES, maskCount),
      alumniOccupation: countsOf(of(MetricKey.ALUMNI_OCCUPATION), OCCUPATIONS, maskCount),
      campaign: campaignDate
        ? countsOf(
            campaign.filter((row) => row.date === campaignDate),
            STAGES,
            maskCount,
          )
        : null,
    };
  });
}
