import {
  FRESHNESS_GREEN_MAX_DAYS,
  FRESHNESS_YELLOW_MAX_DAYS,
  StudentStatus,
  type FreshnessLight,
} from '@nexoedu/shared';

/** Rango de `data_updated_at` que corresponde a un color del semáforo. */
export interface UpdatedAtRange {
  /** Desde este instante (incluido). */
  gte?: Date;
  /** Hasta este instante (sin incluirlo). */
  lt?: Date;
  /** Si también entran los estudiantes que nunca actualizaron (fecha nula). */
  includeNull: boolean;
}

// Colombia no tiene horario de verano desde 1993: la medianoche de Bogotá
// siempre son las 05:00 UTC.
const BOGOTA_OFFSET_MS = 5 * 60 * 60 * 1000;

const bogotaDateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Instante en que empieza en Bogotá el día que fue hace `daysAgo` días. */
function bogotaDayStart(now: Date, daysAgo: number): Date {
  const [year, month, day] = bogotaDateFormat.format(now).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day - daysAgo) + BOGOTA_OFFSET_MS);
}

/**
 * Traduce un color del semáforo a un rango de fechas para filtrar en la base.
 *
 * Tiene que dar lo mismo que `getFreshnessLight`, que cuenta días de calendario
 * en Bogotá: por eso los cortes son medianoches de Bogotá y no "ahora menos N días".
 *
 * @param light Color pedido en el filtro.
 * @param now Instante que se toma como "hoy".
 * @returns Verde: desde hace 90 días (incluye fechas futuras). Amarillo: de 91 a
 *   180 días. Rojo: más de 180 días o nunca actualizado.
 */
export function freshnessToUpdatedAtRange(light: FreshnessLight, now: Date): UpdatedAtRange {
  const greenFrom = bogotaDayStart(now, FRESHNESS_GREEN_MAX_DAYS);
  const yellowFrom = bogotaDayStart(now, FRESHNESS_YELLOW_MAX_DAYS);
  switch (light) {
    case 'GREEN':
      return { gte: greenFrom, includeNull: false };
    case 'YELLOW':
      return { gte: yellowFrom, lt: greenFrom, includeNull: false };
    case 'RED':
      return { lt: yellowFrom, includeNull: true };
  }
}

/**
 * Estados que entran en la lista. Sin filtro se ven activos y egresados; los
 * inactivos solo salen si el admin los pide, para no llenar la lista de retirados.
 */
export function statusesToList(status?: StudentStatus): StudentStatus[] {
  return status ? [status] : [StudentStatus.ACTIVE, StudentStatus.ALUMNI];
}
