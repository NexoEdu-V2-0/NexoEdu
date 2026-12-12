import { toast } from 'sonner';
import { ApiError } from './client';

const GENERIC_MESSAGE = 'Algo salió mal. Intenta de nuevo en un momento.';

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
