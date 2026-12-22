import type { CampaignFieldToUpdate } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import {
  campaignDataSchema,
  toCampaignDataUpdate,
  type CampaignDataForm,
} from './campaign-data.rules';

const values: CampaignDataForm = {
  email: 'ana@example.test',
  phone: '',
  address: 'Cl 72 # 41-30',
  localityId: '1',
  neighborhoodId: '2',
  occupationStatus: '',
  occupationPlace: '',
  occupationSince: '',
};
const OCCUPATION: CampaignFieldToUpdate[] = [
  'occupationStatus',
  'occupationPlace',
  'occupationSince',
];

function errorFields(changes: Partial<CampaignDataForm>, fields: CampaignFieldToUpdate[]) {
  const result = campaignDataSchema(fields, '2026-12-21').safeParse({ ...values, ...changes });
  return result.success ? [] : result.error.issues.map((issue) => issue.path[0]);
}

describe('campaignDataSchema', () => {
  it('solo revisa lo que pide la campaña', () => {
    expect(errorFields({ email: 'malo' }, ['phone'])).toEqual([]);
    expect(errorFields({ email: 'malo' }, ['email'])).toEqual(['email']);
    expect(errorFields({ neighborhoodId: '' }, ['localityId', 'neighborhoodId'])).toEqual([
      'neighborhoodId',
    ]);
  });

  it('pide lugar y fecha si estudia o trabaja, pero no con "Ninguna"', () => {
    expect(errorFields({}, OCCUPATION)).toContain('occupationStatus');
    expect(errorFields({ occupationStatus: 'WORKING' }, OCCUPATION)).toEqual([
      'occupationPlace',
      'occupationSince',
    ]);
    expect(errorFields({ occupationStatus: 'NEITHER' }, OCCUPATION)).toEqual([]);
  });

  it('no acepta una fecha futura', () => {
    const working = { occupationStatus: 'WORKING', occupationPlace: 'Tienda' } as const;
    expect(errorFields({ ...working, occupationSince: '2026-12-22' }, OCCUPATION)).toEqual([
      'occupationSince',
    ]);
    expect(errorFields({ ...working, occupationSince: '2026-12-21' }, OCCUPATION)).toEqual([]);
  });
});

describe('toCampaignDataUpdate', () => {
  it('manda solo los campos pedidos, y lo opcional vacío como null', () => {
    expect(toCampaignDataUpdate(values, ['phone', 'neighborhoodId'])).toEqual({
      phone: null,
      neighborhoodId: 2,
    });
  });

  it('con "Ninguna" borra el lugar y la fecha', () => {
    const neither = { ...values, occupationStatus: 'NEITHER', occupationPlace: 'Viejo' } as const;
    expect(toCampaignDataUpdate(neither, OCCUPATION)).toEqual({
      occupationStatus: 'NEITHER',
      occupationPlace: null,
      occupationSince: null,
    });
  });
});
