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

/** Datos para armar el texto del paginador. */
export interface PaginationLabelInput {
  /** Página actual (empieza en 1). */
  page: number;
  /** Total de páginas. */
  totalPages: number;
  /** Tamaño de página; con `total`, arma el "Mostrando…". */
  pageSize?: number;
  /** Total de filas en todas las páginas. */
  total?: number;
  /** Texto propio que reemplaza al "Mostrando…" (por ejemplo "4 errores"). */
  summary?: string;
}

/**
 * Arma el texto del paginador.
 *
 * @returns Por ejemplo "Mostrando 1–10 de 118 · Página 1 de 12" o "Página 1 de 3".
 */
export function paginationLabel({
  page,
  totalPages,
  pageSize,
  total,
  summary,
}: PaginationLabelInput): string {
  const pageText = `Página ${page} de ${totalPages}`;
  if (summary) return `${pageText} · ${summary}`;
  if (pageSize === undefined || total === undefined || total === 0) return pageText;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return `Mostrando ${from}–${to} de ${total} · ${pageText}`;
}
