import type { ImportInvitationStatus } from '@nexoedu/shared';

/** Invitaciones de un lote en un mismo estado. */
export interface InvitationGroup {
  batchId: string;
  status: ImportInvitationStatus;
  count: number;
  lastSentAt: Date | null;
}

/** Los conteos de invitaciones que viajan en el resumen de un lote. */
export interface InvitationCounts {
  invitationsTotal: number;
  invitationsSent: number;
  invitationsPending: number;
  invitationsFailed: number;
  invitationsSentAt: string | null;
}

/**
 * Id del trabajo de correo. El intento va en el id para que un reenvío no choque
 * con el trabajo anterior (BullMQ ignora un id que ya conoce).
 */
export function invitationJobId(batchId: string, userId: string, attempts: number): string {
  return `invite-${batchId}-${userId}-${attempts}`;
}

/**
 * Cuánto debe llevar quieto un lote (y la propia fila) para dar por perdida una
 * PENDING sin trabajo. Entre crear (o reclamar) la fila y encolarla todavía no hay
 * trabajo, y sin Redis los correos salen uno por uno: un lote grande tarda más que
 * esto, pero va cerrando filas y así se nota que sigue en marcha.
 */
export const LOST_PENDING_AFTER_MS = 5 * 60_000;

/** Lo que hay que saber, además de la fila, para decidir si se reenvía. */
export interface RetryContext {
  /** Si la cola todavía tiene su correo por salir. */
  hasLiveJob: boolean;
  /** Último cambio de cualquier invitación del lote. */
  batchLastActivity: Date | null;
  /** Momento contra el que se mide la antigüedad. */
  now: Date;
}

/**
 * Dice si una invitación se puede volver a enviar.
 * @param row Estado y última modificación de la fila.
 * @param context Estado de su trabajo, actividad del lote y momento actual.
 * @returns true si está FAILED, o PENDING sin trabajo y con ella y todo su lote
 *   quietos desde hace más de 5 minutos.
 */
export function isRetryable(
  row: { status: ImportInvitationStatus; updatedAt: Date },
  { hasLiveJob, batchLastActivity, now }: RetryContext,
): boolean {
  if (row.status === 'FAILED') return true;
  if (row.status !== 'PENDING' || hasLiveJob) return false;
  const isQuiet = (since: Date) => now.getTime() - since.getTime() > LOST_PENDING_AFTER_MS;
  return isQuiet(row.updatedAt) && (batchLastActivity === null || isQuiet(batchLastActivity));
}

/**
 * Suma los grupos de cada lote. Las `SKIPPED` no entran en el total porque ya no
 * hacían falta. Un lote sin filas no aparece en el mapa.
 */
export function toInvitationCounts(groups: InvitationGroup[]): Map<string, InvitationCounts> {
  const result = new Map<string, InvitationCounts>();
  for (const { batchId, status, count, lastSentAt } of groups) {
    const counts = result.get(batchId) ?? {
      invitationsTotal: 0,
      invitationsSent: 0,
      invitationsPending: 0,
      invitationsFailed: 0,
      invitationsSentAt: null,
    };
    if (status === 'SENT') {
      counts.invitationsSent += count;
      counts.invitationsSentAt = lastSentAt?.toISOString() ?? null;
    }
    if (status === 'PENDING') counts.invitationsPending += count;
    if (status === 'FAILED') counts.invitationsFailed += count;
    if (status !== 'SKIPPED') counts.invitationsTotal += count;
    result.set(batchId, counts);
  }
  return result;
}

/**
 * Texto del aviso "terminó la carga". Solo conteos: ningún dato de estudiantes.
 */
export function importFinishedBody(created: number, updated: number, unchanged: number): string {
  return `Estudiantes creados: ${created}. Actualizados: ${updated}. Sin cambios: ${unchanged}.`;
}
