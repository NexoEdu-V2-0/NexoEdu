import { toast } from 'sonner';
import { ApiError } from './client';

const GENERIC_MESSAGE = 'Algo salió mal. Intenta de nuevo en un momento.';

/**
 * Dice si falló pedir un registro por su id porque ese registro no existe.
 *
 * También cuenta el 400: en esas consultas lo único que manda la web es el id de
 * la URL, así que la API solo responde 400 cuando el enlace trae un id mal escrito.
 *
 * @param error El error de la consulta.
 */
export function isMissingRecord(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 400);
}

/**
 * Muestra un error de la API como toast.
 *
 * Si es un {@link ApiError} usamos su mensaje tal cual, porque la API ya lo
 * manda en español y pensado para la persona. Cualquier otro error (un fallo
 * de red, un bug nuestro) se muestra con un mensaje genérico para no enseñar
 * detalles técnicos en pantalla.
 *
 * @param error Lo que se capturó en el `catch` o en el `onError` de TanStack Query.
 */
export function toastApiError(error: unknown): void {
  const message = error instanceof ApiError && error.message ? error.message : GENERIC_MESSAGE;
  toast.error(message);
}
