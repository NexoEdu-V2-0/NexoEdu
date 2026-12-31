import type { CampaignFollowUpStudent, EnrollmentStatus } from '@nexoedu/shared';
import type { XlsxCell } from '../../common/utils/xlsx-sheet';

/** Qué parte de la lista de un colegio cae en la página pedida. */
export interface SchoolSlice {
  /** Posición del colegio en la lista de colegios. */
  index: number;
  skip: number;
  take: number;
}

/**
 * Porcentaje de elegibles que ya actualizaron, con un decimal.
 * @param updated Estudiantes que actualizaron.
 * @param eligible Estudiantes elegibles.
 * @returns el porcentaje; 0 si no hay elegibles (para no dividir por cero).
 */
export function percentUpdated(updated: number, eligible: number): number {
  if (eligible === 0) return 0;
  return Math.round((updated / eligible) * 1000) / 10;
}

/**
 * Reparte una página entre varios colegios que se listan uno detrás de otro.
 *
 * En una distrital cada colegio vive en su propio schema y no se puede ordenar
 * todo en una sola consulta. Con lo que tiene cada colegio sabemos de cuál (o
 * cuáles) sacar la página, sin traer a todos los estudiantes del distrito.
 * Ejemplo: colegios con 30 y 50 estudiantes, página 2 de 25 → del primero se
 * saltan 25 y se toman 5; del segundo se toman los primeros 20.
 * @param totals Cuántos estudiantes tiene cada colegio, en el orden de la lista.
 * @param page Página pedida, desde 1.
 * @param pageSize Tamaño de la página.
 * @returns los pedazos a consultar, en orden.
 */
export function pageSlices(totals: number[], page: number, pageSize: number): SchoolSlice[] {
  const start = (page - 1) * pageSize;
  const end = start + pageSize;
  const slices: SchoolSlice[] = [];
  let offset = 0;
  totals.forEach((total, index) => {
    const from = Math.max(start, offset);
    const to = Math.min(end, offset + total);
    if (from < to) slices.push({ index, skip: from - offset, take: to - from });
    offset += total;
  });
  return slices;
}

/** Encabezados del Excel de seguimiento, en el orden de las columnas. */
export const FOLLOW_UP_HEADERS = [
  'institución',
  'apellidos',
  'nombres',
  'grado',
  'grupo',
  'estado',
  'inscripcion',
  'ultima_actualizacion',
];

const STATE_LABELS: Record<EnrollmentStatus, string> = {
  ENROLLED: 'Inscrito sin actualizar',
  UPDATED: 'Actualizó',
};

const bogotaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Las fechas van como texto con el día de Bogotá: es lo que lee el colegio. */
function exportDate(iso: string | null): string {
  return iso ? bogotaDate.format(new Date(iso)) : '';
}

/**
 * Arma las filas del Excel de seguimiento, en el orden de `FOLLOW_UP_HEADERS`.
 * @param rows Estudiantes en el orden de la tabla.
 * @param schoolName Nombre del colegio para las institucionales (sus filas no lo traen).
 * @returns una fila por estudiante, sin los encabezados.
 */
export function buildFollowUpRows(rows: CampaignFollowUpStudent[], schoolName = ''): XlsxCell[][] {
  return rows.map((row) => [
    row.schoolName ?? schoolName,
    row.lastNames,
    row.firstNames,
    row.gradeCode,
    row.groupName ?? '',
    row.enrollmentStatus ? STATE_LABELS[row.enrollmentStatus] : 'Sin inscribirse',
    exportDate(row.enrolledAt),
    exportDate(row.enrollmentUpdatedAt),
  ]);
}
