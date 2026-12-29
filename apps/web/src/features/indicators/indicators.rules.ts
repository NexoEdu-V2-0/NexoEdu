import {
  SMALL_COUNT_LABEL,
  type FreshnessLight,
  type IndicatorsQuery,
  type MaskedCount,
  type OccupationCategory,
  type SchoolIndicators,
} from '@nexoedu/shared';

const DAY_MS = 24 * 60 * 60 * 1000;

const bogotaDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Periodos del filtro. La API acepta hasta 366 días. */
export const PERIODS = [
  { value: '30', label: '30 días' },
  { value: '90', label: '90 días' },
  { value: '365', label: '1 año' },
] as const;

/** Valor de un periodo en la URL. */
export type Period = (typeof PERIODS)[number]['value'];

/** Lee `period` de la URL; si no es uno de los tres, 90 días (el mismo de la API). */
export function parsePeriod(search: URLSearchParams): Period {
  const value = search.get('period');
  return PERIODS.find((period) => period.value === value)?.value ?? '90';
}

/**
 * Rango de fechas de un periodo, en días de Bogotá.
 *
 * @param period Cuántos días, contando el de hoy.
 * @param now Instante que se toma como "hoy".
 */
export function periodRange(period: Period, now: Date): Required<IndicatorsQuery> {
  const to = bogotaDay.format(now);
  // Restamos sobre la fecha ya convertida: así el cambio de día es el de Bogotá.
  const from = new Date(Date.parse(to) - (Number(period) - 1) * DAY_MS);
  return { from: from.toISOString().slice(0, 10), to };
}

/** Query string de los tableros, solo con los filtros que tienen valor. */
export function toIndicatorsSearch(query: object): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  return search.toString();
}

/** Días de atraso del corte respecto a hoy en Bogotá. */
export function cutoffDelayDays(lastMetricDate: string, now: Date): number {
  return Math.round((Date.parse(bogotaDay.format(now)) - Date.parse(lastMetricDate)) / DAY_MS);
}

/** Fecha `YYYY-MM-DD` con el mes en letras. En UTC, porque no trae hora y se correría un día. */
export function formatDay(date: string, withYear = true): string {
  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(date));
}

/** Conteo para mostrar; el distrito manda ocultos los de 1 a 4. */
export function countText(count: MaskedCount): string {
  if (count === SMALL_COUNT_LABEL) return 'menos de 5';
  return new Intl.NumberFormat('es-CO').format(count);
}

/**
 * Proporción de 0 a 1 entre dos conteos.
 *
 * @returns `null` si alguno viene oculto o el total es 0: no hay porcentaje que
 * mostrar. Se limita a 1 porque en casos raros `updated` supera a `eligible`.
 */
export function ratioOf(part: MaskedCount, total: MaskedCount): number | null {
  if (typeof part !== 'number' || typeof total !== 'number' || total === 0) return null;
  return Math.min(1, part / total);
}

/** 0,58 → "58 %"; sin porcentaje → "—". */
export function ratioText(ratio: number | null): string {
  return ratio === null ? '—' : `${Math.round(ratio * 100)} %`;
}

/** Resta dos conteos sin bajar de 0; oculta el resultado si alguno viene oculto. */
export function missingOf(total: MaskedCount, done: MaskedCount): number | null {
  if (typeof total !== 'number' || typeof done !== 'number') return null;
  return Math.max(0, total - done);
}

/** Orden en que se pintan los colores del semáforo. */
export const LIGHTS: readonly FreshnessLight[] = ['GREEN', 'YELLOW', 'RED'];

/** Color de fondo de cada estado, el mismo punto de `FreshnessChip`. */
export const LIGHT_CLASSES: Record<FreshnessLight, string> = {
  GREEN: 'bg-baq-green-500',
  YELLOW: 'bg-baq-yellow-500',
  RED: 'bg-status-danger',
};

/** Ocupaciones que sí respondieron, en el orden de las barras. */
export const OCCUPATIONS = ['STUDYING', 'WORKING', 'BOTH', 'NEITHER'] as const;

/** Nombre de cada ocupación en los tableros. */
export const OCCUPATION_TEXT: Record<OccupationCategory, string> = {
  STUDYING: 'Estudia',
  WORKING: 'Trabaja',
  BOTH: 'Estudia y trabaja',
  NEITHER: 'Ni estudia ni trabaja',
  UNKNOWN: 'Sin respuesta',
};

/** Color de cada ocupación, el mismo en los dos tableros. */
export const OCCUPATION_CLASSES: Record<(typeof OCCUPATIONS)[number], string> = {
  STUDYING: 'bg-data-blue-5',
  WORKING: 'bg-data-blue-4',
  BOTH: 'bg-data-blue-2',
  NEITHER: 'bg-data-orange-4',
};

/**
 * Egresados que respondieron su ocupación. Es el total de los porcentajes: si se
 * dividiera por todos los egresados, los que no responden los bajarían.
 *
 * @returns `null` si alguna de las cuatro viene oculta y no se puede sumar.
 */
export function respondentsOf(counts: Record<OccupationCategory, MaskedCount>): number | null {
  let total = 0;
  for (const occupation of OCCUPATIONS) {
    const count = counts[occupation];
    if (typeof count !== 'number') return null;
    total += count;
  }
  return total;
}

/** Suma los tres colores (solo con números reales, como los del colegio). */
export function freshnessTotal(counts: Record<FreshnessLight, number>): number {
  return counts.GREEN + counts.YELLOW + counts.RED;
}

/** Un punto de la línea de "% actualizados". */
export interface FreshnessPoint {
  date: string;
  /** De 0 a 100. */
  percent: number;
}

/** Serie de "% actualizados"; los días sin estudiantes no dan porcentaje y se saltan. */
export function freshnessTrend(series: SchoolIndicators['freshness']['series']): FreshnessPoint[] {
  return series.flatMap(({ date, counts }) => {
    const ratio = ratioOf(counts.GREEN, freshnessTotal(counts));
    return ratio === null ? [] : [{ date, percent: Math.round(ratio * 100) }];
  });
}

/** Cambio entre el primer y el último punto: "+7 puntos". Con un solo punto no hay cambio. */
export function trendChange(points: FreshnessPoint[]): string | null {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || points.length < 2) return null;
  const change = last.percent - first.percent;
  return `${change > 0 ? '+' : ''}${change} ${Math.abs(change) === 1 ? 'punto' : 'puntos'}`;
}

/** Nombre de un grado del desglose: "11°", "Egresados" o "Sin dato". */
export function gradeLabel(value: string): string {
  if (value === 'alumni') return 'Egresados';
  return value === 'unknown' ? 'Sin dato' : `${value}°`;
}

/** Del grado 11 hacia abajo; egresados y "sin dato" van al final. */
export function sortGrades<T extends { value: string }>(items: T[]): T[] {
  const rank = (value: string) =>
    value === 'unknown' ? -2 : value === 'alumni' ? -1 : Number(value);
  return [...items].sort((a, b) => rank(b.value) - rank(a.value));
}

/** "1 distrital · 2 institucionales", con las campañas abiertas. */
export function activeCampaignsHint(campaigns: SchoolIndicators['campaigns']): string {
  const active = campaigns.filter((campaign) => campaign.active);
  const district = active.filter((campaign) => campaign.origin === 'DISTRICT').length;
  const own = active.length - district;
  return `${district} ${district === 1 ? 'distrital' : 'distritales'} · ${own} ${own === 1 ? 'institucional' : 'institucionales'}`;
}
