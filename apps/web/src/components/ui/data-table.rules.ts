/**
 * Orden actual de la tabla con la convención de la API (contratos §6.1):
 * `campo` ascendente y `-campo` descendente.
 */
export type DataTableSort = string | undefined;

/**
 * Siguiente orden al pulsar una columna: ascendente, luego descendente y otra
 * vez ascendente. Así la persona siempre ve el efecto del clic.
 *
 * @param current Orden actual.
 * @param key Columna pulsada.
 * @returns El orden nuevo con la convención `campo` / `-campo`.
 */
export function nextSort(current: DataTableSort, key: string): string {
  return current === key ? `-${key}` : key;
}

/** Cantidades que se pueden ver por página. 100 es el máximo que acepta la API. */
export const PAGE_SIZES = [20, 50, 100];

/** Cantidad por página cuando la persona no ha elegido otra (la misma de la API). */
export const DEFAULT_PAGE_SIZE = 20;

/** Lee `pageSize` de la URL; si no es una de las opciones, usa la de siempre. */
export function parsePageSize(params: URLSearchParams): number {
  const size = Number(params.get('pageSize'));
  return PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE;
}

/** Un hueco del paginador: un número de página o los puntos de las que se saltan. */
export type PageItem = number | 'gap-start' | 'gap-end';

/**
 * Páginas que muestra el paginador: la primera, la última y las cercanas a la
 * actual. Nunca son más de siete, así no salta de ancho y cabe en el celular.
 *
 * @returns Por ejemplo `[1, 'gap-start', 5, 6, 7, 'gap-end', 12]`.
 */
export function pageItems(page: number, totalPages: number): PageItem[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, 'gap-end', totalPages];
  if (page >= totalPages - 3) {
    return [1, 'gap-start', ...[4, 3, 2, 1, 0].map((offset) => totalPages - offset)];
  }
  return [1, 'gap-start', page - 1, page, page + 1, 'gap-end', totalPages];
}
