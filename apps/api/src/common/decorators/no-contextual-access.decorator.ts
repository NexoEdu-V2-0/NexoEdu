import { SetMetadata } from '@nestjs/common';

/** Clave de las rutas cerradas al modo soporte del superadmin. */
export const NO_CONTEXTUAL_ACCESS_KEY = 'nexoedu:no-contextual-access';

/**
 * Cierra una ruta de colegio al acceso contextual (HU-21): responde 403 aunque la
 * sesión esté vigente. Va en toda descarga CSV con datos personales, porque el
 * archivo sale del sistema y ya no hay forma de saber quién lo lee.
 */
export function NoContextualAccess() {
  return SetMetadata(NO_CONTEXTUAL_ACCESS_KEY, true);
}
