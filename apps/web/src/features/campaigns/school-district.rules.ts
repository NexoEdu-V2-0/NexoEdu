import { formatCount } from './campaigns.rules';

/** "45 de 120 de tus estudiantes ya participaron", o el aviso si no le aplica a nadie. */
export function schoolParticipationLabel(updated: number, eligible: number): string {
  if (eligible === 0) return 'Ninguno de tus estudiantes cumple los criterios';
  return `${formatCount(updated)} de ${formatCount(eligible)} de tus estudiantes ya participaron`;
}
