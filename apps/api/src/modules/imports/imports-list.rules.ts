import {
  IMPORT_SORT_FIELDS,
  type ImportInvitationsForecast,
  type ImportSortField,
} from '@nexoedu/shared';

/** Orden del historial cuando no se pide otro: la carga más reciente primero. */
export const DEFAULT_IMPORT_SORT = '-createdAt';

/** Valores que acepta `sort` en `GET /imports`: cada campo, ascendente o con `-`. */
export const IMPORT_SORT_VALUES: readonly string[] = IMPORT_SORT_FIELDS.flatMap((field) => [
  field,
  `-${field}`,
]);

/** Orden ya interpretado: campo y dirección. */
export interface ImportSort {
  field: ImportSortField;
  direction: 'asc' | 'desc';
}

/**
 * Convierte el `sort` de la consulta (`createdAt` o `-createdAt`) en campo y dirección.
 * El DTO ya validó el valor; si no llega, se usa el orden por defecto.
 * @param sort valor de la consulta.
 * @returns el campo y la dirección del orden.
 */
export function parseImportSort(sort: string | undefined): ImportSort {
  const value = sort ?? DEFAULT_IMPORT_SORT;
  const descending = value.startsWith('-');
  return {
    field: (descending ? value.slice(1) : value) as ImportSortField,
    direction: descending ? 'desc' : 'asc',
  };
}

/**
 * Cuántas invitaciones saldrían hoy y cuántas otro día si se confirma la carga.
 * @param newCount estudiantes nuevos del lote (cada uno recibe una invitación).
 * @param remainingToday cupo de correos que queda hoy; `null` cuando no hay tope (sin Redis).
 * @returns el pronóstico `{ today, later }`.
 */
export function forecastInvitations(
  newCount: number,
  remainingToday: number | null,
): ImportInvitationsForecast {
  const today = remainingToday === null ? newCount : Math.min(newCount, remainingToday);
  return { today, later: newCount - today };
}
