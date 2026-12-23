/**
 * Reglas puras de la exportación a CSV (HU-57): convierten la respuesta de un
 * tablero en una sola tabla, con una fila por cada número. No consultan nada.
 */
import {
  SMALL_COUNT_LABEL,
  type CatalogsResponse,
  type CountBreakdownItem,
  type DistrictIndicators,
  type FreshnessLight,
  type MaskedCount,
  type OccupationCategory,
  type ParticipationStage,
  type SchoolIndicators,
  type StudentStatus,
} from '@nexoedu/shared';
import { csvEscape } from '../../common/utils/csv-escape';

/** Encabezados de los dos CSV. */
export const INDICATORS_CSV_HEADERS = [
  'Fecha',
  'Indicador',
  'Desglose',
  'Valor',
  'Categoría',
  'Cantidad',
];

const STATUS_LABELS: Record<StudentStatus, string> = {
  ACTIVE: 'Activos',
  ALUMNI: 'Egresados',
  INACTIVE: 'Inactivos',
};
const LIGHT_LABELS: Record<FreshnessLight, string> = {
  GREEN: 'Al día',
  YELLOW: 'Por vencer',
  RED: 'Desactualizado',
};
const STAGE_LABELS: Record<ParticipationStage, string> = {
  eligible: 'Elegibles',
  enrolled: 'Inscritos',
  updated: 'Actualizaron',
};
const OCCUPATION_LABELS: Record<OccupationCategory, string> = {
  STUDYING: 'Estudia',
  WORKING: 'Trabaja',
  BOTH: 'Estudia y trabaja',
  NEITHER: 'Ni estudia ni trabaja',
  UNKNOWN: 'Sin respuesta',
};

const STUDENTS = 'Estudiantes';
const BY_STATUS = 'Estudiantes por estado';
const FRESHNESS = 'Vigencia de los datos';
const GRADUATES = 'Campaña Graduados';
const OCCUPATION = 'Ocupación de egresados';
const CAMPAIGN = 'Participación en campaña';

/** Una fila antes de convertirse en texto. */
interface CsvRow {
  date: string;
  indicator: string;
  breakdown: string;
  value: string;
  category: string;
  count: MaskedCount;
}

/** Traduce el `value` de un desglose (un id o un código) a su nombre. */
type NameOf = (value: string) => string;

/** Nombres de los catálogos; si un valor no está, sale tal cual. */
function catalogNames(catalogs: CatalogsResponse) {
  const lookup = (entries: [string, string][]): NameOf => {
    const names = new Map([...entries, ['unknown', 'Sin dato']]);
    return (value) => names.get(value) ?? value;
  };
  return {
    grade: lookup([
      ...catalogs.grades.map((g): [string, string] => [g.code, g.name]),
      ['alumni', 'Egresados'],
    ]),
    gender: lookup(catalogs.genders.map((g) => [g.code, g.name])),
    locality: lookup(catalogs.localities.map((l) => [String(l.id), l.name])),
    neighborhood: lookup(catalogs.neighborhoods.map((n) => [String(n.id), n.name])),
    // El año de grado y el nombre del grupo ya se leen tal cual.
    plain: lookup([]),
  };
}

/** Una fila por categoría de un conteo. */
function categoryRows<C extends string>(
  base: Omit<CsvRow, 'category' | 'count'>,
  counts: Record<C, MaskedCount>,
  labels: Record<C, string>,
): CsvRow[] {
  return (Object.keys(labels) as C[]).map((key) => ({
    ...base,
    category: labels[key],
    count: counts[key],
  }));
}

/** Los cinco bloques que tienen los dos tableros: la serie y los desgloses. */
function blockRows(
  data: SchoolIndicators | DistrictIndicators,
  names: ReturnType<typeof catalogNames>,
): CsvRow[] {
  const { studentsTotal, studentsByStatus, freshness, graduates, alumniOccupation } = data;
  // Los desgloses son del último corte; sin cortes vienen vacíos.
  const date = data.lastMetricDate ?? '';

  const totals = (breakdown: string, items: CountBreakdownItem<MaskedCount>[], nameOf: NameOf) =>
    items.map((item) => ({
      date,
      indicator: STUDENTS,
      breakdown,
      value: nameOf(item.value),
      category: '',
      count: item.count,
    }));

  const grouped = <C extends string>(
    indicator: string,
    breakdown: string,
    items: { value: string; counts: Record<C, MaskedCount> }[],
    labels: Record<C, string>,
    nameOf: NameOf,
  ) =>
    items.flatMap((item) =>
      categoryRows({ date, indicator, breakdown, value: nameOf(item.value) }, item.counts, labels),
    );

  const series = <C extends string>(
    indicator: string,
    points: { date: string; counts: Record<C, MaskedCount> }[],
    labels: Record<C, string>,
  ) =>
    points.flatMap((point) =>
      categoryRows(
        { date: point.date, indicator, breakdown: 'Total', value: '' },
        point.counts,
        labels,
      ),
    );

  return [
    ...studentsTotal.series.map((point) => ({
      date: point.date,
      indicator: STUDENTS,
      breakdown: 'Total',
      value: '',
      category: '',
      count: point.value,
    })),
    ...totals('Grado', studentsTotal.byGrade, names.grade),
    ...totals('Género', studentsTotal.byGender, names.gender),
    ...totals('Localidad', studentsTotal.byLocality, names.locality),
    ...totals('Barrio', studentsTotal.byNeighborhood, names.neighborhood),

    ...series(BY_STATUS, studentsByStatus.series, STATUS_LABELS),
    ...grouped(BY_STATUS, 'Localidad', studentsByStatus.byLocality, STATUS_LABELS, names.locality),
    ...grouped(
      BY_STATUS,
      'Barrio',
      studentsByStatus.byNeighborhood,
      STATUS_LABELS,
      names.neighborhood,
    ),

    ...series(FRESHNESS, freshness.series, LIGHT_LABELS),
    ...grouped(FRESHNESS, 'Grado', freshness.byGrade, LIGHT_LABELS, names.grade),
    ...grouped(FRESHNESS, 'Localidad', freshness.byLocality, LIGHT_LABELS, names.locality),
    ...grouped(FRESHNESS, 'Barrio', freshness.byNeighborhood, LIGHT_LABELS, names.neighborhood),

    ...series(GRADUATES, graduates.series, STAGE_LABELS),
    ...grouped(GRADUATES, 'Localidad', graduates.byLocality, STAGE_LABELS, names.locality),

    ...series(OCCUPATION, alumniOccupation.series, OCCUPATION_LABELS),
    ...grouped(
      OCCUPATION,
      'Año de grado',
      alumniOccupation.byGraduationYear,
      OCCUPATION_LABELS,
      names.plain,
    ),
    ...grouped(
      OCCUPATION,
      'Localidad',
      alumniOccupation.byLocality,
      OCCUPATION_LABELS,
      names.locality,
    ),
    ...grouped(
      OCCUPATION,
      'Barrio',
      alumniOccupation.byNeighborhood,
      OCCUPATION_LABELS,
      names.neighborhood,
    ),

    ...data.campaigns.flatMap((campaign) =>
      campaign.series.flatMap((point) =>
        categoryRows(
          { date: point.date, indicator: CAMPAIGN, breakdown: 'Campaña', value: campaign.title },
          point.counts,
          STAGE_LABELS,
        ),
      ),
    ),
  ];
}

/** La tabla "Comparación por colegio" del distrito, con el mismo formato. */
function schoolRows(data: DistrictIndicators): CsvRow[] {
  // Solo hay columna de campaña cuando se filtró por una.
  const chosen = data.campaignId ? data.campaigns[0]?.title : undefined;
  return data.schools.flatMap((school) => {
    const base = { date: school.lastMetricDate, breakdown: 'Colegio', value: school.name };
    return [
      { ...base, indicator: STUDENTS, category: '', count: school.studentsTotal },
      { ...base, indicator: BY_STATUS, category: STATUS_LABELS.ALUMNI, count: school.alumni },
      ...categoryRows({ ...base, indicator: FRESHNESS }, school.freshness, LIGHT_LABELS),
      ...categoryRows({ ...base, indicator: GRADUATES }, school.graduates, STAGE_LABELS),
      ...categoryRows(
        { ...base, indicator: OCCUPATION },
        school.alumniOccupation,
        OCCUPATION_LABELS,
      ),
      ...(school.campaign
        ? categoryRows(
            { ...base, indicator: chosen ? `${CAMPAIGN}: ${chosen}` : CAMPAIGN },
            school.campaign,
            STAGE_LABELS,
          )
        : []),
    ];
  });
}

function toCsv(rows: CsvRow[]): string {
  const lines = [INDICATORS_CSV_HEADERS.join(',')];
  for (const row of rows) {
    const count = row.count === SMALL_COUNT_LABEL ? 'menos de 5' : String(row.count);
    const cells = [row.date, row.indicator, row.breakdown, row.value, row.category, count];
    lines.push(cells.map(csvEscape).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

/**
 * CSV del tablero de un colegio.
 * @param data respuesta de `GET /indicators/school`.
 * @param catalogs para poner los nombres de grados, géneros, localidades y barrios.
 * @returns el texto del CSV con fin de línea `\r\n`, sin BOM.
 */
export function buildSchoolIndicatorsCsv(
  data: SchoolIndicators,
  catalogs: CatalogsResponse,
): string {
  const names = catalogNames(catalogs);
  const date = data.lastMetricDate ?? '';
  // El corte por grupo solo existe en el tablero del colegio.
  const byGroup = data.graduates.byGroup.flatMap((item) =>
    categoryRows(
      { date, indicator: GRADUATES, breakdown: 'Grupo', value: names.plain(item.value) },
      item.counts,
      STAGE_LABELS,
    ),
  );
  return toCsv([...blockRows(data, names), ...byGroup]);
}

/**
 * CSV del tablero distrital. Los conteos ocultos salen como "menos de 5".
 * @param data respuesta de `GET /indicators/district`, ya con los conteos ocultos.
 * @param catalogs para poner los nombres de grados, géneros, localidades y barrios.
 * @returns el texto del CSV con fin de línea `\r\n`, sin BOM.
 */
export function buildDistrictIndicatorsCsv(
  data: DistrictIndicators,
  catalogs: CatalogsResponse,
): string {
  return toCsv([...blockRows(data, catalogNames(catalogs)), ...schoolRows(data)]);
}
