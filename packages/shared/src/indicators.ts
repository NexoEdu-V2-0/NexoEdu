import type { CampaignOrigin } from './campaigns';
import type { FreshnessLight } from './freshness';
import type { OccupationStatus, StudentStatus } from './students';

/** Indicadores de los tableros. Cada uno tiene su ficha en `docs/indicators/`. */
export const MetricKey = {
  STUDENTS_TOTAL: 'students_total',
  STUDENTS_BY_STATUS: 'students_by_status',
  FRESHNESS_BY_LIGHT: 'freshness_by_light',
  CAMPAIGN_PARTICIPATION: 'campaign_participation',
  GRADUATES_PROGRESS: 'graduates_progress',
  ALUMNI_OCCUPATION: 'alumni_occupation',
} as const;

/** Valor de `metric_key` en las tablas de métricas. */
export type MetricKey = (typeof MetricKey)[keyof typeof MetricKey];

/**
 * Etapas de `campaign_participation` y `graduates_progress`. Los que "faltan"
 * no se guardan: son `eligible − updated` y se calculan al leer.
 */
export const ParticipationStage = {
  ELIGIBLE: 'eligible',
  ENROLLED: 'enrolled',
  UPDATED: 'updated',
} as const;

/** Etapa en la que está contado un estudiante dentro de una campaña. */
export type ParticipationStage = (typeof ParticipationStage)[keyof typeof ParticipationStage];

/** Ocupación de un egresado; `UNKNOWN` es quien todavía no ha respondido. */
export type OccupationCategory = OccupationStatus | 'UNKNOWN';

/** Marca que reemplaza un conteo pequeño; la web la muestra como "menos de 5". */
export const SMALL_COUNT_LABEL = 'LT5' as const;

/**
 * Conteo que puede venir oculto. En el tablero distrital y en la tabla de
 * colegios del superadmin, los conteos de 1 a 4 llegan como `'LT5'` y la web
 * muestra "menos de 5": casi todos son datos de menores y un número tan pequeño
 * podría identificar a la persona (Ley 1581, regla de conteos pequeños de
 * `docs/indicators/README.md`). El 0 y de 5 en adelante llegan como número, y
 * las tablas siempre guardan el número real.
 */
export type MaskedCount = number | typeof SMALL_COUNT_LABEL;

/** Días que abarca el rango cuando la consulta no manda `from`. */
export const INDICATORS_DEFAULT_RANGE_DAYS = 90;

/** Máximo de días que se puede pedir en un solo rango. */
export const INDICATORS_MAX_RANGE_DAYS = 366;

/**
 * Filtro de fechas de los tableros. Son fechas `YYYY-MM-DD` de Bogotá, ambas
 * incluidas. Sin `to` se toma hoy en Bogotá y sin `from` se toma `to − 89 días`
 * (90 días contando los dos extremos). Un `from` posterior a `to`, o un rango de
 * más de 366 días, responde 400 `VALIDATION_FAILED`.
 */
export interface IndicatorsQuery {
  from?: string;
  to?: string;
}

/** Filtros de `GET /indicators/district`. */
export interface DistrictIndicatorsQuery extends IndicatorsQuery {
  localityId?: number;
  /** Id de una campaña distrital. */
  campaignId?: string;
}

/** Un punto de una serie de tiempo. */
export interface CountPoint<N> {
  /** Fecha del corte, `YYYY-MM-DD`. */
  date: string;
  value: N;
}

/** Un punto de una serie que se divide en categorías. */
export interface CategoryPoint<C extends string, N> {
  /** Fecha del corte, `YYYY-MM-DD`. */
  date: string;
  counts: Record<C, N>;
}

/** Un grupo de un desglose (un grado, un barrio, un año...). */
export interface CountBreakdownItem<N> {
  /**
   * El `dimension_value` tal cual: id de catálogo como texto, código de grado,
   * `'alumni'`, año o nombre de grupo, y `'unknown'` para "Sin dato". La web
   * pone el nombre con sus catálogos.
   */
  value: string;
  count: N;
}

/** Igual que {@link CountBreakdownItem}, pero con un conteo por categoría. */
export interface CategoryBreakdownItem<C extends string, N> {
  /** El `dimension_value` tal cual, como en {@link CountBreakdownItem}. */
  value: string;
  counts: Record<C, N>;
}

// Regla común de todos los bloques: `latest` y los desgloses (`by*`) salen del
// último corte del rango (`lastMetricDate`), y `series` trae un punto por cada
// fecha con datos, solo con la fila total (`dimension_key = 'all'`), de la más
// vieja a la más nueva. Los desgloses traen solo los valores con conteo mayor
// que 0, ordenados por `value` de menor a mayor.

/** Estudiantes registrados (activos y egresados). */
export interface StudentsTotalIndicator<N> {
  latest: N;
  series: CountPoint<N>[];
  /** Grado `'0'` a `'11'`, o `'alumni'`. */
  byGrade: CountBreakdownItem<N>[];
  byGender: CountBreakdownItem<N>[];
  byLocality: CountBreakdownItem<N>[];
  byNeighborhood: CountBreakdownItem<N>[];
}

/** Estudiantes por estado, incluidos los inactivos. */
export interface StudentsByStatusIndicator<N> {
  latest: Record<StudentStatus, N>;
  series: CategoryPoint<StudentStatus, N>[];
  byLocality: CategoryBreakdownItem<StudentStatus, N>[];
  byNeighborhood: CategoryBreakdownItem<StudentStatus, N>[];
}

/** Semáforo de vigencia de los datos. */
export interface FreshnessIndicator<N> {
  latest: Record<FreshnessLight, N>;
  series: CategoryPoint<FreshnessLight, N>[];
  byGrade: CategoryBreakdownItem<FreshnessLight, N>[];
  byLocality: CategoryBreakdownItem<FreshnessLight, N>[];
  byNeighborhood: CategoryBreakdownItem<FreshnessLight, N>[];
}

/** Avance de la campaña Graduados. */
export interface GraduatesProgressIndicator<N> {
  latest: Record<ParticipationStage, N>;
  series: CategoryPoint<ParticipationStage, N>[];
  byLocality: CategoryBreakdownItem<ParticipationStage, N>[];
}

/**
 * Graduados en el tablero del colegio. El corte por grupo solo existe aquí,
 * porque los grupos no se comparan entre colegios.
 */
export interface SchoolGraduatesProgressIndicator extends GraduatesProgressIndicator<number> {
  byGroup: CategoryBreakdownItem<ParticipationStage, number>[];
}

/**
 * Ocupación de los egresados. El "% respondió" es (total − `UNKNOWN`) ÷ total,
 * y el porcentaje de cada ocupación va sobre los que respondieron.
 */
export interface AlumniOccupationIndicator<N> {
  latest: Record<OccupationCategory, N>;
  series: CategoryPoint<OccupationCategory, N>[];
  byGraduationYear: CategoryBreakdownItem<OccupationCategory, N>[];
  byLocality: CategoryBreakdownItem<OccupationCategory, N>[];
  byNeighborhood: CategoryBreakdownItem<OccupationCategory, N>[];
}

/**
 * Participación en una campaña. Hay una por cada campaña con filas en el rango,
 * sin contar Graduados. Las cerradas también salen, con su último valor
 * guardado, y por eso cada una trae su propio `lastMetricDate`. Los números
 * salen solo de las tablas de métricas; el título, el cierre y si está activa se
 * buscan aparte en la campaña para mostrarlos.
 * En casos raros `updated` puede superar a `eligible`: la web limita el
 * porcentaje a 100.
 */
export interface CampaignParticipationItem<N> {
  campaignId: string;
  origin: CampaignOrigin;
  title: string;
  /** Fecha y hora de cierre, ISO 8601 en UTC (Graduados no sale aquí, así que nunca es nula). */
  endsAt: string;
  /**
   * `true` si la campaña está abierta hoy. Sirve para separar las activas de las
   * cerradas (la tarjeta "Campañas activas" solo cuenta las abiertas).
   */
  active: boolean;
  lastMetricDate: string;
  latest: Record<ParticipationStage, N>;
  series: CategoryPoint<ParticipationStage, N>[];
}

/**
 * Respuesta de `GET /indicators/school` (administrador, sobre su colegio). Lee
 * solo `school_metrics_daily`. Los números no se enmascaran, porque el admin ya
 * puede ver a sus estudiantes uno por uno.
 */
export interface SchoolIndicators {
  tenantId: string;
  from: string;
  to: string;
  /**
   * Último corte del rango. `null` si no hay ninguno: en ese caso `latest` va en
   * 0 y las series, los desgloses y `campaigns` van vacíos.
   */
  lastMetricDate: string | null;
  studentsTotal: StudentsTotalIndicator<number>;
  studentsByStatus: StudentsByStatusIndicator<number>;
  freshness: FreshnessIndicator<number>;
  graduates: SchoolGraduatesProgressIndicator;
  alumniOccupation: AlumniOccupationIndicator<number>;
  campaigns: CampaignParticipationItem<number>[];
}

/**
 * Fila de la tabla "Comparación por colegio" del superadmin. Sale de las filas
 * `all` de `school_metrics_daily` del último corte de cada colegio en el rango,
 * unidas a `public.tenants`.
 */
export interface SchoolComparisonRow {
  tenantId: string;
  name: string;
  /** Localidad del colegio, no la de residencia de los estudiantes. */
  locality: { id: number; name: string };
  lastMetricDate: string;
  studentsTotal: MaskedCount;
  alumni: MaskedCount;
  freshness: Record<FreshnessLight, MaskedCount>;
  graduates: Record<ParticipationStage, MaskedCount>;
  alumniOccupation: Record<OccupationCategory, MaskedCount>;
  /**
   * La campaña distrital elegida en `campaignId`; `null` si no hay filtro o el
   * colegio no tiene filas de esa campaña.
   */
  campaign: Record<ParticipationStage, MaskedCount> | null;
}

/**
 * Respuesta de `GET /indicators/district` (superadmin). Lee
 * `district_metrics_daily`, y `school_metrics_daily` solo para `schools` y
 * `activeSchools`.
 *
 * Con `localityId`, `latest` y `series` salen de las filas
 * `dimension_key = 'locality'` (localidad de residencia del estudiante),
 * `byNeighborhood` se limita a los barrios de esa localidad y los desgloses que
 * no existen por localidad (`byGrade`, `byGender`, `byLocality`,
 * `byGraduationYear`) vienen vacíos. En cambio, `schools` se filtra por la
 * localidad del colegio, y `campaigns` sigue con el total distrital porque no
 * tiene corte por localidad.
 */
export interface DistrictIndicators {
  from: string;
  to: string;
  localityId: number | null;
  campaignId: string | null;
  lastMetricDate: string | null;
  /** Colegios con filas en el último corte. No se enmascara: no es dato de personas. */
  activeSchools: number;
  studentsTotal: StudentsTotalIndicator<MaskedCount>;
  studentsByStatus: StudentsByStatusIndicator<MaskedCount>;
  freshness: FreshnessIndicator<MaskedCount>;
  graduates: GraduatesProgressIndicator<MaskedCount>;
  alumniOccupation: AlumniOccupationIndicator<MaskedCount>;
  /** Solo campañas distritales; con `campaignId` trae únicamente esa. */
  campaigns: CampaignParticipationItem<MaskedCount>[];
  schools: SchoolComparisonRow[];
}

/**
 * Respuesta 202 de `POST /indicators/recalculate` (superadmin). El cálculo sigue
 * en segundo plano dentro de la API, para todos los colegios activos y al final
 * el distrito. Si ya hay uno corriendo responde 409 `METRICS_RUN_IN_PROGRESS`.
 */
export interface RecalculateIndicatorsResponse {
  /** Día de Bogotá que se está calculando, `YYYY-MM-DD`. */
  metricDate: string;
}
