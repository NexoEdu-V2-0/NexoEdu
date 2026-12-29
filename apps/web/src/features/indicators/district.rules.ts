import type {
  DistrictIndicators,
  DistrictIndicatorsQuery,
  Locality,
  MaskedCount,
  Neighborhood,
  OccupationCategory,
  SchoolComparisonRow,
  SchoolIndicators,
} from '@nexoedu/shared';
import {
  countText,
  missingOf,
  OCCUPATIONS,
  parsePeriod,
  periodRange,
  ratioOf,
  ratioText,
} from './indicators.rules';

/**
 * Lee de la URL los filtros del tablero distrital. Lo que no tenga sentido se
 * ignora en vez de mandarlo a la API.
 */
export function parseDistrictFilters(search: URLSearchParams, now: Date): DistrictIndicatorsQuery {
  const query: DistrictIndicatorsQuery = periodRange(parsePeriod(search), now);
  const localityId = Number(search.get('localityId'));
  if (Number.isInteger(localityId) && localityId > 0) query.localityId = localityId;
  const campaignId = search.get('campaignId');
  if (campaignId) query.campaignId = campaignId;
  return query;
}

/**
 * Proporción de una ocupación sobre los egresados que respondieron.
 *
 * El total sale de restar (egresados − sin respuesta) y no de sumar las cuatro:
 * basta una oculta para que la suma no se pueda hacer.
 *
 * @param alumni Total de egresados del mismo grupo.
 */
export function occupationRatio(
  counts: Record<OccupationCategory, MaskedCount>,
  occupation: (typeof OCCUPATIONS)[number],
  alumni: MaskedCount,
): number | null {
  const respondents = missingOf(alumni, counts.UNKNOWN);
  return respondents === null ? null : ratioOf(counts[occupation], respondents);
}

/**
 * Serie del semáforo sin los cortes que traen un conteo oculto: sin los tres
 * números no se puede sacar el porcentaje de ese día.
 */
export function numericSeries(
  series: DistrictIndicators['freshness']['series'],
): SchoolIndicators['freshness']['series'] {
  return series.flatMap(({ date, counts }) => {
    const { GREEN, YELLOW, RED } = counts;
    return typeof GREEN === 'number' && typeof YELLOW === 'number' && typeof RED === 'number'
      ? [{ date, counts: { GREEN, YELLOW, RED } }]
      : [];
  });
}

/** Indicadores que se pueden pintar por barrio. */
export type MapIndicator = 'updated' | 'students' | 'neither';

/** Escala de un indicador: los cortes entre clases y sus nombres. */
export interface IndicatorScale {
  /** Texto del selector. */
  label: string;
  /** Título de la leyenda. */
  title: string;
  /** Desde qué valor empieza cada clase, sin contar la primera. */
  breaks: readonly number[];
  labels: readonly string[];
  /** Fondo y texto de cada clase, de menor a mayor. */
  classes: readonly string[];
}

// No son los colores del semáforo, para no confundir un barrio con el estado de
// un estudiante. Las dos clases más oscuras llevan texto blanco por contraste.
const BLUES = [
  'bg-data-blue-1',
  'bg-data-blue-2',
  'bg-data-blue-3',
  'bg-data-blue-4 text-white',
  'bg-data-blue-5 text-white',
] as const;
const ORANGES = [
  'bg-data-orange-1',
  'bg-data-orange-2',
  'bg-data-orange-3',
  'bg-data-orange-4',
  'bg-data-orange-5 text-white',
] as const;

/** Escalas de cada indicador. Los porcentajes van de 0 a 100. */
export const INDICATOR_SCALES: Record<MapIndicator, IndicatorScale> = {
  updated: {
    label: '% actualizados',
    title: '% de datos actualizados',
    breaks: [40, 50, 60, 70],
    labels: ['Menos de 40 %', '40 a 49 %', '50 a 59 %', '60 a 69 %', '70 % o más'],
    classes: BLUES,
  },
  students: {
    label: 'Estudiantes',
    title: 'Estudiantes por barrio',
    breaks: [1000, 2500, 5000, 7500],
    labels: ['Menos de 1.000', '1.000 a 2.499', '2.500 a 4.999', '5.000 a 7.499', '7.500 o más'],
    classes: BLUES,
  },
  neither: {
    label: '% ni estudia ni trabaja',
    title: '% ni estudia ni trabaja',
    breaks: [15, 20, 25, 30],
    labels: ['Menos de 15 %', '15 a 19 %', '20 a 24 %', '25 a 29 %', '30 % o más'],
    classes: ORANGES,
  },
};

/** Datos de un barrio, listos para la tabla y el mapa. */
export interface NeighborhoodRow {
  id: number;
  code: string;
  name: string;
  locality: string;
  students: MaskedCount;
  freshness: DistrictIndicators['freshness']['latest'] | null;
  /** De 0 a 1; `null` si no se puede mostrar. */
  updated: number | null;
  neither: number | null;
  /** `neither` no se muestra porque alguno de sus conteos es menor que 5. */
  neitherHidden: boolean;
}

/**
 * Une los tres desgloses por barrio con el catálogo. Salen todos los barrios,
 * también los que no tienen estudiantes.
 *
 * @param data Respuesta del tablero; con localidad elegida solo salen los suyos.
 */
export function neighborhoodRows(
  data: DistrictIndicators,
  neighborhoods: Neighborhood[],
  localities: Locality[],
): NeighborhoodRow[] {
  const students = new Map(data.studentsTotal.byNeighborhood.map((row) => [row.value, row.count]));
  const freshness = new Map(data.freshness.byNeighborhood.map((row) => [row.value, row.counts]));
  const occupation = new Map(
    data.alumniOccupation.byNeighborhood.map((row) => [row.value, row.counts]),
  );
  const alumni = new Map(
    data.studentsByStatus.byNeighborhood.map((row) => [row.value, row.counts.ALUMNI]),
  );
  const localityNames = new Map(localities.map((locality) => [locality.id, locality.name]));

  return neighborhoods
    .filter(({ localityId }) => data.localityId === null || localityId === data.localityId)
    .map(({ id, code, name, localityId }) => {
      const key = String(id);
      const total = students.get(key) ?? 0;
      const lights = freshness.get(key) ?? null;
      const jobs = occupation.get(key);
      const graduates = alumni.get(key) ?? 0;
      return {
        id,
        code,
        name,
        locality: localityNames.get(localityId) ?? '',
        students: total,
        freshness: lights,
        updated: lights ? ratioOf(lights.GREEN, total) : null,
        neither: jobs ? occupationRatio(jobs, 'NEITHER', graduates) : null,
        neitherHidden: [jobs?.NEITHER, jobs?.UNKNOWN, graduates].includes('LT5'),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

/** Valor de un barrio en un indicador: conteo, porcentaje de 0 a 100 o `null`. */
export function indicatorValue(row: NeighborhoodRow, indicator: MapIndicator): number | null {
  if (indicator === 'students') return typeof row.students === 'number' ? row.students : null;
  const ratio = row[indicator];
  return ratio === null ? null : Math.round(ratio * 100);
}

/** Posición (0 a 4) de un valor dentro de su escala. */
export function scaleStep(indicator: MapIndicator, value: number): number {
  return INDICATOR_SCALES[indicator].breaks.filter((limit) => value >= limit).length;
}

/** Cómo se pinta un barrio: la posición en la escala, oculto o sin datos. */
export type MapShade = number | 'hidden' | 'empty';

/**
 * Tono de un barrio en el mapa. "Oculto" y "sin datos" se pintan distinto: en
 * uno sí hay estudiantes, pero son tan pocos que no se dice cuántos.
 */
export function mapShade(row: NeighborhoodRow, indicator: MapIndicator): MapShade {
  if (row.students === 0) return 'empty';
  const value = indicatorValue(row, indicator);
  if (value !== null) return scaleStep(indicator, value);
  return indicator === 'neither' && !row.neitherHidden && row.students !== 'LT5'
    ? 'empty'
    : 'hidden';
}

/** Lo que dice el mapa al pasar por un barrio. */
export function mapValueText(row: NeighborhoodRow, indicator: MapIndicator): string {
  const shade = mapShade(row, indicator);
  if (shade === 'empty') return 'Sin datos';
  if (row.students === 'LT5') return 'Menos de 5 estudiantes';
  if (shade === 'hidden') return 'No se muestra: son menos de 5';
  if (indicator === 'students') return `${countText(row.students)} estudiantes`;
  const text = ratioText(row[indicator]);
  return indicator === 'updated'
    ? `${text} con datos actualizados`
    : `${text} ni estudia ni trabaja`;
}

/** Columnas por las que se ordena la comparación de colegios. */
export type SchoolSortKey =
  'name' | 'locality' | 'students' | 'updated' | 'graduates' | 'neither' | 'campaign';

/** Cifras de un colegio ya convertidas a proporción. */
export function schoolRatios(row: SchoolComparisonRow) {
  return {
    updated: ratioOf(row.freshness.GREEN, row.studentsTotal),
    graduates: ratioOf(row.graduates.updated, row.graduates.eligible),
    neither: occupationRatio(row.alumniOccupation, 'NEITHER', row.alumni),
    campaign: row.campaign ? ratioOf(row.campaign.updated, row.campaign.eligible) : null,
  };
}

function sortValue(row: SchoolComparisonRow, key: SchoolSortKey): string | number | null {
  if (key === 'name') return row.name;
  if (key === 'locality') return row.locality.name;
  // Un "menos de 5" va entre 0 y 5; el valor exacto no se sabe.
  if (key === 'students') return typeof row.studentsTotal === 'number' ? row.studentsTotal : 1;
  return schoolRatios(row)[key];
}

/**
 * Filtra por nombre y ordena los colegios. La API los manda todos juntos.
 *
 * @param sort Convención `campo` / `-campo`. Los que no tienen porcentaje van al
 * final en los dos sentidos: un "—" no es ni el mejor ni el peor.
 */
export function visibleSchools(
  schools: SchoolComparisonRow[],
  search: string,
  sort: string,
): SchoolComparisonRow[] {
  const descending = sort.startsWith('-');
  const key = (descending ? sort.slice(1) : sort) as SchoolSortKey;
  const text = plainText(search);
  return schools
    .filter((school) => plainText(school.name).includes(text))
    .sort((a, b) => {
      const left = sortValue(a, key);
      const right = sortValue(b, key);
      if (left === null || right === null) {
        return Number(left === null) - Number(right === null);
      }
      const order =
        typeof left === 'string' ? left.localeCompare(String(right), 'es') : left - Number(right);
      return (descending ? -order : order) || a.name.localeCompare(b.name, 'es');
    });
}

/** Sin tildes ni mayúsculas, para que "tecnica" encuentre "Técnica". */
function plainText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();
}
