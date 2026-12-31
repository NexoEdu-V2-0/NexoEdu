import type { CampaignDetail } from '@nexoedu/shared';

/** Campaña ficticia para las pruebas; cada una cambia solo lo que le importa. */
export function buildCampaign(overrides: Partial<CampaignDetail> = {}): CampaignDetail {
  return {
    id: 'c1',
    origin: 'INSTITUTIONAL',
    title: 'Actualiza tus datos',
    description: 'Confirma tu correo y tu teléfono.',
    category: 'DATA_UPDATE',
    canDiscard: false,
    startsAt: '2026-12-12T05:00:00.000Z',
    endsAt: '2027-02-01T04:59:59.000Z',
    status: 'ACTIVE',
    criteria: {},
    fieldsToUpdate: ['email', 'phone'],
    emailMessage: '',
    imageUrl: null,
    isSystemCampaign: false,
    ...overrides,
    // El origen, el cierre y el alcance van atados en el tipo; aquí se mezclan a mano.
  } as CampaignDetail;
}
