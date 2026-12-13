/**
 * Semáforo de vigencia de los datos de un estudiante: qué tan reciente es su
 * última actualización.
 */
export type FreshnessLight = 'GREEN' | 'YELLOW' | 'RED';

/** Hasta cuántos días desde la última actualización el semáforo sigue en verde. */
export const FRESHNESS_GREEN_MAX_DAYS = 90;

/** Hasta cuántos días desde la última actualización el semáforo sigue en amarillo. */
export const FRESHNESS_YELLOW_MAX_DAYS = 180;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Formateador de fechas en la zona horaria de Bogotá. 'en-CA' devuelve YYYY-MM-DD.
const bogotaDateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Convierte un instante en la fecha de calendario de Bogotá, expresada como
 * milisegundos UTC de la medianoche de ese día (así se pueden restar fechas).
 */
function toBogotaDay(instant: Date): number {
  const [year, month, day] = bogotaDateFormat.format(instant).split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

/**
 * Calcula el semáforo de vigencia de un dato.
 *
 * Los días se cuentan entre las fechas de calendario en America/Bogota, no
 * entre instantes UTC: así una actualización hecha a las 11 p. m. en Bogotá
 * no se corre un día por ser ya "mañana" en UTC.
 *
 * @param lastUpdate Fecha de la última actualización, o `null` si nunca se actualizó.
 * @param today Instante que se toma como "hoy".
 * @returns `GREEN` si pasaron 90 días o menos (o la fecha es futura), `YELLOW` de 91 a 180,
 * y `RED` con más de 180 días o si nunca se actualizó.
 */
export function getFreshnessLight(lastUpdate: Date | null, today: Date): FreshnessLight {
  if (lastUpdate === null) {
    return 'RED';
  }
  const days = Math.round((toBogotaDay(today) - toBogotaDay(lastUpdate)) / MS_PER_DAY);
  if (days <= FRESHNESS_GREEN_MAX_DAYS) {
    return 'GREEN';
  }
  if (days <= FRESHNESS_YELLOW_MAX_DAYS) {
    return 'YELLOW';
  }
  return 'RED';
}
