import { ApiError } from './client';

const MAX_RETRIES = 2;

/**
 * Decide si TanStack Query vuelve a intentar una consulta que falló.
 *
 * Un 4xx no se arregla repitiendo (datos inválidos, sin permiso, no existe), así
 * que no reintentamos. Los 5xx y los fallos de red sí, porque Render gratis a
 * veces tarda en despertar.
 *
 * @param failureCount Cuántas veces ha fallado ya la consulta.
 * @param error El error de la última vez.
 * @returns `true` si vale la pena reintentar.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < MAX_RETRIES;
}
