import type { CampaignFollowUp, CampaignReminderResponse } from '@nexoedu/shared';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** A quiénes les llega el recordatorio: los que faltan, inscritos o no. */
export function reminderAudience({
  missing,
  enrolled,
}: Pick<CampaignFollowUp, 'missing' | 'enrolled'>): string {
  const who = missing === 1 ? 'al estudiante' : `a los ${missing} estudiantes`;
  const pending = missing === 1 ? 'todavía no actualiza' : 'todavía no actualizan';
  return (
    `Enviaremos un correo y una notificación ${who} de grado 11 que ${pending} sus datos ` +
    `(${missing - enrolled} sin inscribirse y ${plural(enrolled, 'inscrito', 'inscritos')}).`
  );
}

/** Resumen de lo que se envió, con los que no tienen la cuenta activa. */
export function reminderSentLabel({
  notified,
  skippedPendingActivation,
}: CampaignReminderResponse): string {
  const sent = `Recordatorio enviado a ${plural(notified, 'estudiante', 'estudiantes')}.`;
  if (skippedPendingActivation === 0) return sent;
  return `${sent} ${plural(skippedPendingActivation, 'no tiene', 'no tienen')} la cuenta activa.`;
}

/**
 * Cuándo se puede volver a enviar, en hora de Bogotá.
 *
 * @param details `details` del 409 `REMINDER_TOO_SOON`.
 */
export function tooSoonLabel(details: unknown): string {
  const next = (details as { nextAllowedAt?: unknown } | null | undefined)?.nextAllowedAt;
  if (typeof next !== 'string' || Number.isNaN(Date.parse(next))) {
    return 'Espera 24 horas antes de volver a enviarlo.';
  }
  const when = new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'America/Bogota',
  }).format(new Date(next));
  return `Podrás enviar otro desde el ${when}.`;
}
