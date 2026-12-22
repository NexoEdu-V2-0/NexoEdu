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
