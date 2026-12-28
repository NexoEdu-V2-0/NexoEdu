import { describe, expect, it } from 'vitest';
import { CampaignStatus, type CampaignInput } from '@nexoedu/shared';
import {
  campaignChanges,
  isCampaignLimitReached,
  newCampaign,
  isAnnounceable,
  newCampaignNoticeTitle,
  normalizeOccupationFields,
} from './campaigns.rules';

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

describe('aviso de campaña nueva', () => {
  // 8 p. m. en Bogotá del 22 de diciembre (ya es 23 en UTC).
  const now = new Date('2026-12-23T01:00:00Z');
  const row = { status: 'ACTIVE' as const, startsAt: now, endsAt: new Date('2027-01-30Z') };

  it('avisa si empieza hoy en Bogotá, aunque sea más tarde', () => {
    expect(isAnnounceable({ ...row, startsAt: new Date('2026-12-23T04:59:00Z') }, now)).toBe(true);
    expect(isAnnounceable({ ...row, startsAt: new Date('2026-12-23T05:00:00Z') }, now)).toBe(false);
  });

  it('no avisa de borradores ni de campañas vencidas', () => {
    expect(isAnnounceable({ ...row, status: 'DRAFT' }, now)).toBe(false);
    expect(isAnnounceable({ ...row, endsAt: new Date('2026-12-01Z') }, now)).toBe(false);
  });

  it('recorta un título que no cabe en la notificación', () => {
    expect(newCampaignNoticeTitle('Censo')).toBe('Nueva campaña: Censo');
    const long = newCampaignNoticeTitle('a'.repeat(200));
    expect(long).toHaveLength(120);
    expect(long.endsWith('…')).toBe(true);
  });
});

describe('normalizeOccupationFields', () => {
  const study = ['studyPlace', 'studySince', 'workPlace', 'workSince'] as const;

  it('agrega los campos nuevos a quien pide lugar o fecha, en el orden del contrato', () => {
    expect(
      normalizeOccupationFields(['occupationSince', 'occupationStatus', 'email', 'studyPlace']),
    ).toEqual(['email', 'occupationStatus', 'occupationSince', ...study]);
  });

  it('sin occupationStatus no deja lugares ni fechas sueltos', () => {
    expect(normalizeOccupationFields(['phone', 'occupationPlace', ...study])).toEqual(['phone']);
  });

  it('no agrega nada a quien solo pide el estado o no pide ocupación', () => {
    expect(normalizeOccupationFields(['occupationStatus'])).toEqual(['occupationStatus']);
    expect(normalizeOccupationFields(['email', 'phone'])).toEqual(['email', 'phone']);
  });
});
