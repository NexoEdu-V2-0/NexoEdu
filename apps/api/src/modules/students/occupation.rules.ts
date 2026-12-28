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

/**
 * Dice si el cuerpo es del formulario viejo (un solo lugar y fecha). Con que
 * llegue uno de los campos nuevos, los viejos se ignoran.
 */
export function usesOnlyLegacyFields(input: StudyWorkInput): boolean {
  return STUDY_WORK_FIELDS.every((field) => input[field] === undefined);
}

/**
 * Reparte el lugar y la fecha del formulario viejo según el estado. Lo que no se
 * mandó sigue en `undefined`, para que una actualización parcial no lo borre.
 * @param status Estado con el que queda el estudiante.
 * @param place Lugar único del formulario viejo.
 * @param since Fecha única del formulario viejo.
 * @returns las parejas que corresponden al estado.
 */
export function splitLegacyOccupation(
  status: OccupationStatus | null,
  place: string | null | undefined,
  since: string | null | undefined,
): StudyWorkInput {
  return {
    ...(acceptsStudy(status) ? { studyPlace: place, studySince: since } : {}),
    ...(acceptsWork(status) ? { workPlace: place, workSince: since } : {}),
  };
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
 * Igual que `findStudyWorkErrors`, pero para el formulario viejo: el error va en
 * el campo que llegó, no en el que se habría repartido.
 * @param status Estado con el que queda el estudiante.
 * @param sent Lugar y fecha enviados, con el nombre de campo de cada endpoint.
 * @param today Fecha de hoy en Bogotá, `YYYY-MM-DD`.
 * @returns los errores por campo; vacío si todo está bien.
 */
export function findLegacyOccupationErrors(
  status: OccupationStatus | null,
  sent: {
    place: { field: string; value: string | null | undefined };
    since: { field: string; value: string | null | undefined };
  },
  today: string,
): FieldError[] {
  const errors: FieldError[] = [];
  const hasPair = acceptsStudy(status) || acceptsWork(status);
  for (const { field, value } of [sent.place, sent.since]) {
    if (!hasPair && placeOrNull(value)) {
      errors.push({ field, message: notAccepted(status, 'study') });
    }
  }
  if (hasPair && sent.since.value && sent.since.value > today) {
    errors.push({ field: sent.since.field, message: 'La fecha no puede ser futura.' });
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
  if (!usesOnlyLegacyFields(input)) return findStudyWorkErrors(input.status, input, today);
  return findLegacyOccupationErrors(
    input.status,
    {
      place: { field: 'place', value: input.place },
      since: { field: 'since', value: input.since },
    },
    today,
  );
}

/**
 * Pasa el cuerpo a los datos que se guardan. Es un PUT: reemplaza el estado y las
 * dos parejas, así que lo que no se mandó queda en null.
 * @param input Cuerpo ya revisado con `findOccupationErrors`.
 * @returns los datos como deben quedar.
 */
export function applyOccupation(input: OccupationRequest): OccupationData {
  const values = usesOnlyLegacyFields(input)
    ? splitLegacyOccupation(input.status, input.place, input.since)
    : input;
  return {
    occupationStatus: input.status,
    studyPlace: placeOrNull(values.studyPlace),
    studySince: values.studySince ? new Date(values.studySince) : null,
    workPlace: placeOrNull(values.workPlace),
    workSince: values.workSince ? new Date(values.workSince) : null,
  };
}

/**
 * Calcula el lugar y la fecha únicos que todavía lee el front viejo: los de
 * estudio y, si no hay, los de trabajo. Se toma la pareja completa para no
 * juntar el lugar de una con la fecha de la otra.
 * @param data Parejas guardadas.
 * @returns los dos campos obsoletos del detalle.
 */
export function legacyOccupation(data: StudyWorkData): {
  occupationPlace: string | null;
  occupationSince: Date | null;
} {
  const hasStudy = data.studyPlace !== null || data.studySince !== null;
  return {
    occupationPlace: hasStudy ? data.studyPlace : data.workPlace,
    occupationSince: hasStudy ? data.studySince : data.workSince,
  };
}
