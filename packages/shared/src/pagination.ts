/**
 * Parámetros de consulta para una lista paginada en el servidor.
 *
 * `pageSize` tiene un máximo de 100 (lo valida la API); aquí solo se describe
 * la forma del contrato, no la validación en sí.
 */
export interface PageQuery {
  /** Número de página, empezando en 1. */
  page: number;
  /** Tamaño de página (máximo 100). */
  pageSize: number;
  /** Texto de búsqueda libre, opcional. */
  search?: string;
  /** Campo de orden (contratos §6.1): `name` ascendente, `-name` descendente. */
  sort?: string;
}

/**
 * Resultado paginado genérico que devuelve la API para cualquier listado.
 */
export interface PageResult<T> {
  /** Elementos de la página actual. */
  items: T[];
  /** Total de elementos que hay en todas las páginas. */
  total: number;
  /** Página actual (la misma que se pidió). */
  page: number;
  /** Tamaño de página (el mismo que se pidió). */
  pageSize: number;
}
