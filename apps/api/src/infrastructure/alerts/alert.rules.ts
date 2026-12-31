import type { SecurityEventType } from './alert.types';

/**
 * Pausa entre dos alertas del mismo tipo. Es fija a propósito: si el ataque
 * sigue, el equipo recibe un correo cada media hora y no cientos.
 */
export const ALERT_COOLDOWN_MINUTES = 30;

/** Nombre en español de cada evento, para el texto del correo. */
const EVENT_LABELS: Record<SecurityEventType, string> = {
  LOGIN_FAILED: 'inicios de sesión fallidos',
  CROSS_TENANT_DENIED: 'accesos denegados entre instituciones',
  SERVER_ERROR: 'errores del servidor (5xx)',
  MAIL_FAILED: 'correos que agotaron sus reintentos',
};

/**
 * Deja solo los eventos que caen dentro de la ventana deslizante.
 * @param timestamps momentos de los eventos, en milisegundos.
 * @param nowMs momento actual, en milisegundos.
 * @param windowMinutes tamaño de la ventana.
 * @returns los eventos de los últimos `windowMinutes` minutos (el límite exacto ya cuenta como fuera).
 */
export function trimToWindow(timestamps: number[], nowMs: number, windowMinutes: number): number[] {
  const oldestAllowed = nowMs - windowMinutes * 60_000;
  return timestamps.filter((timestamp) => timestamp > oldestAllowed);
}

/** Indica si la cantidad de eventos alcanzó el umbral (igual al umbral ya cuenta). */
export function hasReachedThreshold(count: number, threshold: number): boolean {
  return count >= threshold;
}

/**
 * Decide si toca enviar el correo según la pausa.
 * @param lastSentMs momento de la última alerta de este tipo, o `undefined` si nunca se envió.
 * @param nowMs momento actual.
 * @returns `true` si nunca se envió o ya pasó la pausa de 30 minutos.
 */
export function isCooldownOver(lastSentMs: number | undefined, nowMs: number): boolean {
  if (lastSentMs === undefined) return true;
  return nowMs - lastSentMs >= ALERT_COOLDOWN_MINUTES * 60_000;
}

/**
 * Arma el texto `detail` del correo. Solo lleva tipo, cantidad, ventana y hora:
 * nunca correos, documentos ni otros datos personales.
 */
export function buildAlertDetail(
  type: SecurityEventType,
  count: number,
  windowMinutes: number,
  now: Date,
): string {
  const hour = now.toLocaleString('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'short',
    timeStyle: 'short',
  });
  return `Se registraron ${count} ${EVENT_LABELS[type]} en los últimos ${windowMinutes} minutos (hora de Bogotá: ${hour}).`;
}
