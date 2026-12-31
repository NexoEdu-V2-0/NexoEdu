import type { OccupationRequest, OccupationStatus } from '@nexoedu/shared';

/** Dónde y desde cuándo estudia y trabaja, como se guarda en la base. */
export interface StudyWorkData {
  studyPlace: string | null;
  /** Columna `date`: medianoche UTC. */
  studySince: Date | null;
  workPlace: string | null;
  /** Columna `date`: medianoche UTC. */
  workSince: Date | null;
}

/** Ocupación de un estudiante como se guarda en la base. */
export interface OccupationData extends StudyWorkData {
  occupationStatus: OccupationStatus | null;
}

/** Las dos parejas como llegan en el cuerpo de la petición. */
export interface StudyWorkInput {
  studyPlace?: string | null;
  studySince?: string | null;
  workPlace?: string | null;
  workSince?: string | null;
}

/** Error de un campo, con el mismo formato de `details` de la API. */
interface FieldError {
  field: string;
  message: string;
}

/** Campos de las parejas de estudio y trabajo. */
export const STUDY_WORK_FIELDS = ['studyPlace', 'studySince', 'workPlace', 'workSince'] as const;

/** Campos que mueve este cambio; son los que se comparan y quedan en el historial. */
export const OCCUPATION_FIELDS = ['occupationStatus', ...STUDY_WORK_FIELDS] as const;

const bogotaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Fecha de hoy en Bogotá. A las 8 p. m. de Barranquilla en UTC ya es mañana,
 * así que no sirve cortar el ISO del instante.
 * @param now Instante que se toma como "ahora".
 * @returns la fecha como `YYYY-MM-DD`.
 */
export function occupationToday(now: Date): string {
  return bogotaDate.format(now);
}

/** Un texto vacío se guarda como null, igual que en el alta del estudiante. */
function placeOrNull(place: string | null | undefined): string | null {
  return place?.trim() || null;
}

/** Indica si con ese estado se acepta la pareja de estudio. */
export function acceptsStudy(status: OccupationStatus | null): boolean {
  return status === 'STUDYING' || status === 'BOTH';
}

/** Indica si con ese estado se acepta la pareja de trabajo. */
export function acceptsWork(status: OccupationStatus | null): boolean {
  return status === 'WORKING' || status === 'BOTH';
}

/** Por qué no se acepta un dato de la pareja que no corresponde al estado. */
function notAccepted(status: OccupationStatus | null, pair: 'study' | 'work'): string {
  if (status === null) return 'Elige primero si estudias o trabajas.';
  if (status === 'NEITHER') return 'Déjalo vacío si no estudias ni trabajas.';
  return pair === 'study' ? 'Déjalo vacío si no estudias.' : 'Déjalo vacío si no trabajas.';
}

/**
 * Revisa las dos parejas contra el estado y la fecha de hoy. Solo mira lo que se
 * mandó con algún valor.
 * @param status Estado con el que queda el estudiante.
 * @param input Parejas enviadas.
 * @param today Fecha de hoy en Bogotá, `YYYY-MM-DD`.
 * @returns los errores por campo; vacío si todo está bien.
 */
export function findStudyWorkErrors(
  status: OccupationStatus | null,
  input: StudyWorkInput,
  today: string,
): FieldError[] {
  const errors: FieldError[] = [];
  for (const field of STUDY_WORK_FIELDS) {
    const value = placeOrNull(input[field]);
    if (!value) continue;
    const pair = field.startsWith('study') ? 'study' : 'work';
    const accepted = pair === 'study' ? acceptsStudy(status) : acceptsWork(status);
    if (!accepted) errors.push({ field, message: notAccepted(status, pair) });
    else if (field.endsWith('Since') && value > today) {
      errors.push({ field, message: 'La fecha no puede ser futura.' });
    }
  }
  return errors;
}

/**
 * Revisa las reglas que dependen de más de un campo o de la fecha de hoy.
 * @param input Cuerpo ya validado en formato por el DTO.
 * @param today Fecha de hoy en Bogotá, `YYYY-MM-DD`.
 * @returns los errores por campo; vacío si todo está bien.
 */
export function findOccupationErrors(input: OccupationRequest, today: string): FieldError[] {
  return findStudyWorkErrors(input.status, input, today);
}

/**
 * Pasa el cuerpo a los datos que se guardan. Es un PUT: reemplaza el estado y las
 * dos parejas, así que lo que no se mandó queda en null.
 * @param input Cuerpo ya revisado con `findOccupationErrors`.
 * @returns los datos como deben quedar.
 */
export function applyOccupation(input: OccupationRequest): OccupationData {
  return {
    occupationStatus: input.status,
    studyPlace: placeOrNull(input.studyPlace),
    studySince: input.studySince ? new Date(input.studySince) : null,
    workPlace: placeOrNull(input.workPlace),
    workSince: input.workSince ? new Date(input.workSince) : null,
  };
}
