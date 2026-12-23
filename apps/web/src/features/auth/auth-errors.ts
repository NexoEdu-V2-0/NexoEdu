import { ErrorCode } from '@nexoedu/shared';
import { ApiError } from '@/lib/api/client';

/**
 * Indica si el enlace del correo (activar o restablecer) ya no sirve: venció,
 * se usó o lo reemplazó uno más nuevo.
 *
 * @param error Lo que lanzó la petición.
 */
export function isInvalidLink(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === ErrorCode.TOKEN_EXPIRED_OR_USED || error.status === 404 || error.status === 410)
  );
}

/**
 * Mensaje para el aviso general de un formulario de cuenta: el de la API, que ya
 * viene en español, o uno genérico si falló la red.
 *
 * @param error Lo que lanzó la petición.
 */
export function authErrorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Intenta de nuevo en un momento.';
}
