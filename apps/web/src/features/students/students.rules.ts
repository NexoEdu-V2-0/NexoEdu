const bogotaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Único grado en el que se puede marcar "Por graduarse". */
export const GRADUATION_GRADE = '11';

/**
 * Edad cumplida según la fecha de Bogotá, igual que la calcula la API.
 *
 * @param birthDate Fecha de nacimiento en formato YYYY-MM-DD.
 * @param now Instante que se toma como "hoy".
 */
export function ageInYears(birthDate: string, now: Date): number {
  const today = bogotaDate.format(now);
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return today.slice(5) < birthDate.slice(5) ? years - 1 : years;
}

/**
 * Saca los errores por campo de un error de la API (`details: [{ field, message }]`).
 *
 * @param details Lo que venga en `ApiError.details`; si no tiene esa forma, se ignora.
 */
export function fieldErrorsFrom(details: unknown): { field: string; message: string }[] {
  if (!Array.isArray(details)) return [];
  return details.filter(
    (item): item is { field: string; message: string } =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as { field?: unknown }).field === 'string' &&
      typeof (item as { message?: unknown }).message === 'string',
  );
}
