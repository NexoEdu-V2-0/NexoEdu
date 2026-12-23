import {
  CONTEXTUAL_ACCESS_DURATION_MINUTES,
  CONTEXTUAL_ACCESS_REASON_MAX_LENGTH,
  CONTEXTUAL_ACCESS_REASON_MIN_LENGTH,
} from '@nexoedu/shared';

/** Fechas de una sesión que deciden si todavía sirve. */
export interface AccessSessionDates {
  expiresAt: Date;
  closedAt: Date | null;
}

/**
 * Quita los espacios de los extremos del motivo.
 * @param reason texto tal como llegó.
 * @returns el motivo recortado; si no es texto, lo devuelve igual para que lo rechace el validador.
 */
export function normalizeReason<T>(reason: T): T | string {
  return typeof reason === 'string' ? reason.trim() : reason;
}

/**
 * Indica si un motivo ya recortado tiene un largo permitido.
 * @param reason motivo sin espacios en los extremos.
 * @returns `true` entre el mínimo y el máximo, incluidos.
 */
export function isValidReason(reason: string): boolean {
  return (
    reason.length >= CONTEXTUAL_ACCESS_REASON_MIN_LENGTH &&
    reason.length <= CONTEXTUAL_ACCESS_REASON_MAX_LENGTH
  );
}

/**
 * Calcula cuándo vence una sesión que se abre ahora.
 * @param now momento de apertura.
 * @returns la fecha de vencimiento.
 */
export function sessionExpiresAt(now: Date): Date {
  return new Date(now.getTime() + CONTEXTUAL_ACCESS_DURATION_MINUTES * 60_000);
}

/**
 * Indica si una sesión sigue sirviendo.
 * @param session fechas de la sesión.
 * @param now momento en que se pregunta.
 * @returns `true` si no se cerró y todavía no vence (justo al vencer ya no sirve).
 */
export function isSessionActive(session: AccessSessionDates, now: Date): boolean {
  return session.closedAt === null && session.expiresAt.getTime() > now.getTime();
}

/**
 * El modo soporte es de solo lectura.
 * @param method método HTTP de la petición.
 * @returns `true` solo para GET, como decidió Habith (22 dic). HEAD queda fuera aunque
 * Express lo atienda con los manejadores `@Get`: el front nunca lo usa.
 */
export function canUseContextualAccess(method: string): boolean {
  return method === 'GET';
}
