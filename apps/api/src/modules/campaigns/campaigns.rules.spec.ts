import { describe, expect, it } from 'vitest';
import { CampaignStatus, type CampaignInput } from '@nexoedu/shared';
import { campaignChanges, isCampaignLimitReached, newCampaign } from './campaigns.rules';

describe('Tope de campañas abiertas', () => {
  it.each([
    [19, false],
    [20, true],
    [21, true],
  ])('con %i abiertas devuelve %s', (count, reached) => {
    expect(isCampaignLimitReached(count)).toBe(reached);
  });
});

describe('Fechas de campaña', () => {
  const now = new Date('2026-12-30T04:00:00.000Z');
  const input: CampaignInput = {
    title: 'Datos',
    description: '',
    startsAt: '2026-12-29T15:00:00.000Z',
    endsAt: '2026-12-30T03:00:00.000Z',
    status: CampaignStatus.ACTIVE,
    fieldsToUpdate: ['email'],
    emailMessage: '',
  };
  const row = {
    id: 'campaign',
    imageKey: null,
    ...newCampaign(input, 'admin', new Date('2026-12-28T15:00:00.000Z')),
  };

  it('rechaza un inicio en el pasado o un cierre anterior al inicio al crear', () => {
    expect(() => newCampaign(input, 'admin', now)).toThrow();
    expect(() =>
      newCampaign({ ...input, startsAt: '2027-01-01T12:00:00.000Z' }, 'admin', now),
    ).toThrow();
  });

  it('reabre desde el día siguiente en Bogotá, aunque el día UTC ya haya cambiado', () => {
    expect(() => campaignChanges(row, { endsAt: '2026-12-30T04:59:59.999Z' }, now)).toThrow();
    expect(campaignChanges(row, { endsAt: '2026-12-30T05:00:00.000Z' }, now).status).toBe('ACTIVE');
  });
});
