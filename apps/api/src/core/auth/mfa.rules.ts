/** Los códigos TOTP de las apps de autenticación son 6 dígitos. */
export const MFA_CODE_PATTERN = /^\d{6}$/;

/**
 * Códigos errados que aguanta una cuenta dentro de la ventana. El límite por IP no
 * basta: quien ya tiene la contraseña puede repartir los intentos entre muchas IPs.
 */
export const MFA_MAX_FAILURES = 5;
/** Ventana en la que se cuentan esos errores; al salir de ella se puede reintentar. */
export const MFA_FAILURE_WINDOW_MS = 15 * 60_000;

/** Indica si la cuenta ya gastó sus intentos y no se le debe revisar otro código. */
export function isMfaLockedOut(failures: number): boolean {
  return failures >= MFA_MAX_FAILURES;
}

/**
 * - `DISABLED`: no ha configurado nada.
 * - `PENDING`: tiene secreto pero no ha probado un código; el login no lo pide.
 * - `ENABLED`: el login exige el código.
 */
export type MfaState = 'DISABLED' | 'PENDING' | 'ENABLED';

/** Estado del MFA según las columnas de `public.users`. */
export function mfaState(user: { mfaSecret: string | null; mfaEnabledAt: Date | null }): MfaState {
  if (!user.mfaSecret) return 'DISABLED';
  return user.mfaEnabledAt ? 'ENABLED' : 'PENDING';
}

/**
 * Un código vale una sola vez: tampoco se aceptan los de intervalos anteriores al
 * último usado, aunque sigan dentro de la tolerancia del reloj.
 */
export function isStepReused(step: number, lastUsedStep: number | null): boolean {
  return lastUsedStep !== null && step <= lastUsedStep;
}
