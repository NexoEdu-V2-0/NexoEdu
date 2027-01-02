import type { CampaignDetail, CampaignStage } from '@nexoedu/shared';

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
    stages: [],
    document: null,
    imageUrl: null,
    isSystemCampaign: false,
    ...overrides,
    // El origen, el cierre y el alcance van atados en el tipo; aquí se mezclan a mano.
  } as CampaignDetail;
}

/** Tres etapas ficticias, con la que se pida en curso (desde 0). */
export function buildStages(current: number): CampaignStage[] {
  const startedAt = (index: number) => (index <= current ? '2027-02-16T15:00:00.000Z' : null);
  return [
    {
      name: 'Inscripciones',
      message: '',
      link: null,
      estimatedEndDate: '2027-02-15',
      startedAt: '2027-02-01T05:00:00.000Z',
    },
    {
      name: 'Revisión de inscritos',
      message: 'Estamos revisando la lista.',
      link: 'https://ejemplo.co/postulacion',
      estimatedEndDate: '2027-02-26',
      startedAt: startedAt(1),
    },
    {
      name: 'Cierre',
      message: '',
      link: null,
      estimatedEndDate: null,
      startedAt: startedAt(2),
    },
  ];
}
