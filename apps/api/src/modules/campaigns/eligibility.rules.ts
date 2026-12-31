import type { EligibilityCriteria, StudentStatus } from '@nexoedu/shared';

/**
 * Los estados que pueden entrar a una campaña. Un inactivo (retirado o
 * trasladado) ya no entra a la plataforma, así que invitarlo solo bajaría el
 * porcentaje de participación. Los egresados sí entran, por eso cuentan.
 */
const ELIGIBLE_STATUSES: StudentStatus[] = ['ACTIVE', 'ALUMNI'];

/** Datos del estudiante que miran los criterios de una campaña. */
export interface EligibilityStudent {
  /** Fecha de nacimiento (columna `date`, llega como medianoche UTC). */
  birthDate: Date;
  gradeCode: string;
  status: StudentStatus;
  genderCode: string;
  /** Localidad de residencia del estudiante, no la del colegio. */
  localityId: number;
  neighborhoodId: number;
  readyToGraduate: boolean;
}

/**
 * Filtro de estudiantes equivalente a unos criterios, listo para pasarlo a
 * Prisma. Un campo sin valor no filtra.
 */
export interface StudentCriteriaFilter {
  gradeCodes?: string[];
  /** Siempre viene: como mínimo saca a los inactivos. Vacía no deja pasar a nadie. */
  statuses: StudentStatus[];
  genderCodes?: string[];
  localityIds?: number[];
  neighborhoodIds?: number[];
  readyToGraduate?: boolean;
  /** Nacidos este día o antes (sale de la edad mínima). */
  bornOnOrBefore?: Date;
  /** Nacidos después de este día (sale de la edad máxima). */
  bornAfter?: Date;
}

const bogotaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Fecha de hoy en Bogotá como texto `YYYY-MM-DD`.
 * @param now Instante que se toma como "ahora".
 * @returns la fecha de calendario en America/Bogota.
 */
export function bogotaToday(now: Date): string {
  return bogotaDate.format(now);
}

/**
 * Edad cumplida en una fecha de Bogotá.
 *
 * Se compara el texto `MM-DD` en vez de restar milisegundos: así no hay líos
 * con años bisiestos ni con la hora. Quien nació un 29 de febrero cumple años
 * el 1 de marzo en los años que no son bisiestos (igual que `age()` de Postgres).
 * @param birthDate Fecha de nacimiento (columna `date`).
 * @param today Fecha de hoy en Bogotá, `YYYY-MM-DD`.
 * @returns los años cumplidos.
 */
export function ageOn(birthDate: Date, today: string): number {
  const birth = birthDate.toISOString().slice(0, 10);
  const years = Number(today.slice(0, 4)) - Number(birth.slice(0, 4));
  return today.slice(5) < birth.slice(5) ? years - 1 : years;
}

/** Una lista vacía o ausente significa "no filtrar por este criterio". */
function passes<T>(allowed: T[] | undefined, value: T): boolean {
  return !allowed || allowed.length === 0 || allowed.includes(value);
}

/**
 * Indica si un estudiante cumple los criterios de una campaña.
 *
 * Es la misma regla que aplica la consulta de `EligibilityRepository`; esta
 * versión sirve para volver a revisar a un solo estudiante (por ejemplo, al
 * inscribirse) sin ir a la base.
 * Un inactivo nunca cumple, aunque la campaña no filtre por estado.
 * @param student Datos del estudiante.
 * @param criteria Criterios de la campaña. Una lista vacía no filtra.
 * @param today Fecha de hoy en Bogotá, `YYYY-MM-DD` (para la edad).
 * @returns `true` si cumple todos los criterios que tienen valor.
 */
export function isEligible(
  student: EligibilityStudent,
  criteria: EligibilityCriteria,
  today: string,
): boolean {
  const age = ageOn(student.birthDate, today);
  return (
    ELIGIBLE_STATUSES.includes(student.status) &&
    passes(criteria.grades, student.gradeCode) &&
    passes(criteria.statuses, student.status) &&
    passes(criteria.genderCodes, student.genderCode) &&
    passes(criteria.localityIds, student.localityId) &&
    passes(criteria.neighborhoodIds, student.neighborhoodId) &&
    (criteria.minAge === undefined || age >= criteria.minAge) &&
    (criteria.maxAge === undefined || age <= criteria.maxAge) &&
    (criteria.readyToGraduate === undefined || criteria.readyToGraduate === student.readyToGraduate)
  );
}

/**
 * Fecha de hace `years` años como medianoche UTC (así se guardan las columnas
 * `date`). Si hoy es 29 de febrero y ese año no fue bisiesto, se usa el 28:
 * quien nació el 28 ya cumplió años y quien nació el 1 de marzo todavía no.
 */
function yearsBefore(today: string, years: number): Date {
  const year = Number(today.slice(0, 4)) - years;
  let monthDay = today.slice(5);
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  if (monthDay === '02-29' && !isLeap) monthDay = '02-28';
  return new Date(`${year}-${monthDay}T00:00:00Z`);
}

/** Devuelve la lista solo si filtra algo; vacía o ausente no filtra. */
function listFilter<T>(values: T[] | undefined): T[] | undefined {
  return values && values.length > 0 ? values : undefined;
}

/**
 * Traduce unos criterios a un filtro de estudiantes para contar o listar en
 * la base sin traer a todos a memoria.
 *
 * La edad se vuelve un rango de fechas de nacimiento: tener al menos N años es
 * haber nacido hace N años o antes, y tener como mucho M es haber nacido
 * después de hace M + 1 años. Tiene que dar lo mismo que `isEligible`.
 * @param criteria Criterios de la campaña.
 * @param today Fecha de hoy en Bogotá, `YYYY-MM-DD`.
 * @returns el filtro con los campos que filtran algo; `statuses` va siempre.
 */
export function toStudentFilter(
  criteria: EligibilityCriteria,
  today: string,
): StudentCriteriaFilter {
  return {
    gradeCodes: listFilter(criteria.grades),
    statuses: ELIGIBLE_STATUSES.filter((status) => passes(criteria.statuses, status)),
    genderCodes: listFilter(criteria.genderCodes),
    localityIds: listFilter(criteria.localityIds),
    neighborhoodIds: listFilter(criteria.neighborhoodIds),
    readyToGraduate: criteria.readyToGraduate,
    bornOnOrBefore: criteria.minAge === undefined ? undefined : yearsBefore(today, criteria.minAge),
    bornAfter: criteria.maxAge === undefined ? undefined : yearsBefore(today, criteria.maxAge + 1),
  };
}
