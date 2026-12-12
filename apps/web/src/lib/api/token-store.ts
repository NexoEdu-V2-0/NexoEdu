// El access token vive solo en esta variable, nunca en localStorage ni en
// sessionStorage: si una página llegara a tener un XSS, desde ahí no se podría
// leer. Al recargar la pestaña se pierde y la sesión se recupera con el refresh
// (la cookie HttpOnly la manda el navegador solo).
let accessToken: string | null = null;

/**
 * Devuelve el access token de la sesión actual.
 *
 * @returns El token, o `null` si no hay sesión.
 */
export function getAccessToken(): string | null {
  return accessToken;
}

/**
 * Guarda el access token que devolvió el login o el refresh.
 *
 * @param token Access token JWT que entregó la API.
 */
export function setAccessToken(token: string): void {
  accessToken = token;
}

/** Borra el access token (al cerrar sesión o cuando el refresh falla). */
export function clear(): void {
  accessToken = null;
}
