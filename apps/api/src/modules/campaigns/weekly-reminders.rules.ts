import type { CampaignRef } from './follow-up.repository';

/** Campaña abierta de un colegio con los estudiantes que todavía no la responden. */
export interface PendingCampaign {
  ref: CampaignRef;
  title: string;
  schoolName: string;
  endsAt: Date | null;
  isSystemCampaign: boolean;
  recipients: { userId: string; email: string }[];
}

/** El correo que le toca a un estudiante. `campaign` es null si solo está en rojo. */
export interface WeeklyReminder {
  userId: string;
  email: string;
  campaign: Omit<PendingCampaign, 'recipients'> | null;
}

/**
 * Deja un solo recordatorio por estudiante. Si tiene varias campañas pendientes
 * se nombra la primera en el orden de Mis campañas (Graduados y luego la que
 * cierra antes). Quien no debe ninguna pero está en rojo recibe el aviso de datos.
 * @param campaigns Campañas abiertas del colegio, en cualquier orden.
 * @param redAccounts Estudiantes con el semáforo en rojo.
 * @param excluded Usuarios que no se deben escribir (inactivos o ya avisados).
 * @returns los recordatorios por enviar.
 */
export function pickReminders(
  campaigns: PendingCampaign[],
  redAccounts: { userId: string; email: string }[],
  excluded: ReadonlySet<string>,
): WeeklyReminder[] {
  const byUser = new Map<string, WeeklyReminder>();
  for (const { recipients, ...campaign } of [...campaigns].sort(byUrgency)) {
    for (const { userId, email } of recipients) {
      if (!byUser.has(userId)) byUser.set(userId, { userId, email, campaign });
    }
  }
  for (const { userId, email } of redAccounts) {
    if (!byUser.has(userId)) byUser.set(userId, { userId, email, campaign: null });
  }
  return [...byUser.values()].filter(({ userId }) => !excluded.has(userId));
}

/** Graduados primero; después la que cierra antes. */
function byUrgency(a: PendingCampaign, b: PendingCampaign): number {
  if (a.isSystemCampaign !== b.isSystemCampaign) return a.isSystemCampaign ? -1 : 1;
  return (a.endsAt?.getTime() ?? Infinity) - (b.endsAt?.getTime() ?? Infinity);
}
