/**
 * Fecha corta "10/12/2026" con la fecha de Bogotá. La API manda UTC, así que
 * sin la zona una fecha de la noche saldría con el día siguiente.
 *
 * @param iso Fecha en ISO 8601.
 * @returns La fecha como dd/mm/aaaa.
 */
export function formatBogotaDate(iso: string): string {
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Bogota',
  }).format(new Date(iso));
}
