// Lo que una pantalla de verificación en dos pasos le pasa a la siguiente. Vive solo
// en memoria, igual que el access token: nada de esto puede ir en la URL ni en el
// historial. Al recargar se pierde y hay que volver a escribir la contraseña.
let challenge: string | null = null;
let pendingSetup: PendingMfaSetup | null = null;

/** Con qué arranca el recorrido de configuración, según desde dónde se llegó. */
export type PendingMfaSetup =
  /** Desde el login: la contraseña recién escrita, para no pedirla dos veces. */
  | { from: 'login'; currentPassword: string }
  /** Desde la cuenta: el diálogo ya la confirmó y la API entregó los datos del QR. */
  | { from: 'account'; otpauthUrl: string };

/** Devuelve el `mfaToken` del login a medias, o `null` si no hay uno. */
export function getMfaChallenge(): string | null {
  return challenge;
}

/** Guarda el `mfaToken` que devolvió `POST /auth/login` (`null` para borrarlo). */
export function setMfaChallenge(token: string | null): void {
  challenge = token;
}

/** Devuelve con qué arrancar la configuración, o `null` si no se está empezando una. */
export function getPendingMfaSetup(): PendingMfaSetup | null {
  return pendingSetup;
}

/** Guarda con qué arrancar la configuración (`null` para borrarlo). */
export function setPendingMfaSetup(pending: PendingMfaSetup | null): void {
  pendingSetup = pending;
}
