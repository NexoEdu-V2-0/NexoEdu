import type { CampaignFollowUpStudent, EnrollmentStatus } from '@nexoedu/shared';
import { csvEscape } from '../../common/utils/csv-escape';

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

/** Encabezados del CSV de seguimiento, en el orden de las columnas. */
export const FOLLOW_UP_CSV_HEADERS = [
  'colegio',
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

/** En el CSV las fechas van como día de Bogotá: es lo que lee el colegio en Excel. */
function csvDate(iso: string | null): string {
  return iso ? bogotaDate.format(new Date(iso)) : '';
}

/**
 * Arma el CSV del seguimiento. Cada celda pasa por `csvEscape` porque los
 * nombres los escribe la gente y podrían empezar con `=` (inyección de CSV).
 * @param rows Estudiantes en el orden de la tabla.
 * @param schoolName Nombre del colegio para las institucionales (sus filas no lo traen).
 * @returns el texto del CSV con fin de línea `\r\n`, sin BOM.
 */
export function buildFollowUpCsv(rows: CampaignFollowUpStudent[], schoolName = ''): string {
  const lines = [FOLLOW_UP_CSV_HEADERS.join(',')];
  for (const row of rows) {
    const cells = [
      row.schoolName ?? schoolName,
      row.lastNames,
      row.firstNames,
      row.gradeCode,
      row.groupName ?? '',
      row.enrollmentStatus ? STATE_LABELS[row.enrollmentStatus] : 'Sin inscribirse',
      csvDate(row.enrolledAt),
      csvDate(row.enrollmentUpdatedAt),
    ];
    lines.push(cells.map(csvEscape).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}
