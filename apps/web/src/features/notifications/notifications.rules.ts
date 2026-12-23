import type { NotificationItem, PageResult } from '@nexoedu/shared';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const TIME_ZONE = 'America/Bogota';

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE });
const timeFormat = new Intl.DateTimeFormat('es-CO', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: TIME_ZONE,
});
const monthFormat = new Intl.DateTimeFormat('es-CO', { month: 'short', timeZone: TIME_ZONE });

/**
 * Fecha de una notificación, con el día de Bogotá: "Hace 12 min", "Hace 3 h",
 * "Ayer, 4:15 p. m.", "14 dic" y, si es de otro año, "14 dic 2025".
 *
 * @param iso Fecha de creación en ISO 8601.
 * @param now Momento actual en milisegundos.
 * @param short En el celular se acorta: "12 min", "3 h", "Ayer".
 */
export function notificationDate(iso: string, now: number, short = false): string {
  const date = new Date(iso);
  const elapsed = now - date.getTime();
  const prefix = short ? '' : 'Hace ';

  // También cubre un reloj del equipo atrasado, que daría minutos negativos.
  if (elapsed < MINUTE) return 'Ahora';
  if (elapsed < HOUR) return `${prefix}${Math.floor(elapsed / MINUTE)} min`;

  const day = dayFormat.format(date);
  if (day === dayFormat.format(now)) return `${prefix}${Math.floor(elapsed / HOUR)} h`;
  // Bogotá no cambia de hora, así que restar 24 horas siempre cae en el día anterior.
  if (day === dayFormat.format(now - DAY)) {
    return short ? 'Ayer' : `Ayer, ${timeFormat.format(date)}`;
  }

  const [year, , dayOfMonth] = day.split('-');
  const label = `${Number(dayOfMonth)} ${monthFormat.format(date).replace('.', '')}`;
  return year === dayFormat.format(now).slice(0, 4) ? label : `${label} ${year}`;
}

/**
 * Página que sigue, o `undefined` si ya no hay más.
 *
 * @param last Última página que respondió la API.
 */
export function nextPage({
  page,
  pageSize,
  total,
}: PageResult<NotificationItem>): number | undefined {
  return page * pageSize < total ? page + 1 : undefined;
}

/**
 * Junta las páginas en una sola lista. Si llega una notificación nueva entre una
 * página y otra, las demás se corren y la última de la anterior se repite; por
 * eso se quitan los ids repetidos.
 *
 * @param pages Páginas cargadas, en orden.
 */
export function flattenPages(pages: PageResult<NotificationItem>[]): NotificationItem[] {
  const byId = new Map(pages.flatMap(({ items }) => items).map((item) => [item.id, item]));
  return [...byId.values()];
}
