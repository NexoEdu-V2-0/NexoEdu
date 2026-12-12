import type { CookieOptions } from 'express';

/** Nombre de la cookie que transporta el token de renovación. */
export const refreshCookieName = 'nx_refresh';

/** Devuelve las opciones comunes para emitir y borrar la cookie de renovación. */
export function refreshCookieOptions(secure: boolean): CookieOptions {
  return { httpOnly: true, secure, sameSite: 'strict', path: '/' };
}
