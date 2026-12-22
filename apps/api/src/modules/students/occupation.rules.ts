import type { OccupationRequest, OccupationStatus } from '@nexoedu/shared';

/** Ocupación de un estudiante como se guarda en la base. */
export interface OccupationData {
  occupationStatus: OccupationStatus | null;
  occupationPlace: string | null;
  /** Columna `date`: medianoche UTC. */
  occupationSince: Date | null;
}

/** Campos que mueve este cambio; son los que se comparan y quedan en el historial. */
export const OCCUPATION_FIELDS = [
  'occupationStatus',
  'occupationPlace',
  'occupationSince',
] as const;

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

/**
 * Revisa las reglas que dependen de más de un campo o de la fecha de hoy.
 * @param input Cuerpo ya validado en formato por el DTO.
 * @param today Fecha de hoy en Bogotá, `YYYY-MM-DD`.
 * @returns los errores por campo; vacío si todo está bien.
 */
export function findOccupationErrors(
  input: OccupationRequest,
  today: string,
): { field: string; message: string }[] {
  const errors: { field: string; message: string }[] = [];
  if (input.status === 'NEITHER') {
    // Si no estudia ni trabaja no hay dónde ni desde cuándo.
    const message = 'Déjalo vacío si no estudias ni trabajas.';
    if (placeOrNull(input.place)) errors.push({ field: 'place', message });
    if (input.since) errors.push({ field: 'since', message });
  } else if (input.since && input.since > today) {
    errors.push({ field: 'since', message: 'La fecha no puede ser futura.' });
  }
  return errors;
}

/**
 * Pasa el cuerpo a los datos que se guardan. Es un PUT: reemplaza los tres
 * campos, así que lo que no se mandó queda en null.
 * @param input Cuerpo ya revisado con `findOccupationErrors`.
 * @returns los datos como deben quedar.
 */
export function applyOccupation(input: OccupationRequest): OccupationData {
  return {
    occupationStatus: input.status,
    occupationPlace: placeOrNull(input.place),
    occupationSince: input.since ? new Date(input.since) : null,
  };
}
