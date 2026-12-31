import type { CampaignFieldToUpdate, StudentDetail } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import {
  asksOnlyOccupation,
  campaignDataSchema,
  toCampaignDataForm,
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
  studyPlace: '',
  studySince: '',
  workPlace: '',
  workSince: '',
};
const OCCUPATION: CampaignFieldToUpdate[] = [
  'occupationStatus',
  'occupationPlace',
  'occupationSince',
  'studyPlace',
  'studySince',
  'workPlace',
  'workSince',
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

  it('pide la pareja de cada situación, y ninguna con "Ninguna"', () => {
    expect(errorFields({}, OCCUPATION)).toContain('occupationStatus');
    expect(errorFields({ occupationStatus: 'WORKING' }, OCCUPATION)).toEqual([
      'workPlace',
      'workSince',
    ]);
    expect(errorFields({ occupationStatus: 'BOTH' }, OCCUPATION)).toEqual([
      'studyPlace',
      'studySince',
      'workPlace',
      'workSince',
    ]);
    expect(errorFields({ occupationStatus: 'NEITHER' }, OCCUPATION)).toEqual([]);
  });

  it('no acepta una fecha futura', () => {
    const working = { occupationStatus: 'WORKING', workPlace: 'Tienda' } as const;
    expect(errorFields({ ...working, workSince: '2026-12-22' }, OCCUPATION)).toEqual(['workSince']);
    expect(errorFields({ ...working, workSince: '2026-12-21' }, OCCUPATION)).toEqual([]);
  });
});

describe('toCampaignDataForm', () => {
  const student = {
    email: 'ana@example.test',
    phone: null,
    address: null,
    localityId: 1,
    neighborhoodId: 2,
  } as StudentDetail;

  it('llena la ocupación con las dos parejas ya guardadas', () => {
    const saved = {
      occupationStatus: 'BOTH',
      studyPlace: 'SENA',
      studySince: '2026-02-01',
      workPlace: 'Tienda',
      workSince: '2026-06-01',
    } as const;
    expect(toCampaignDataForm({ ...student, ...saved })).toMatchObject(saved);
  });

  it('deja la ocupación vacía si nunca la reportó', () => {
    const never = {
      occupationStatus: null,
      studyPlace: null,
      studySince: null,
      workPlace: null,
      workSince: null,
    };
    expect(toCampaignDataForm({ ...student, ...never })).toMatchObject({
      occupationStatus: '',
      studyPlace: '',
      studySince: '',
      workPlace: '',
      workSince: '',
    });
  });
});

describe('toCampaignDataUpdate', () => {
  it('manda solo los campos pedidos, y lo opcional vacío como null', () => {
    expect(toCampaignDataUpdate(values, ['phone', 'neighborhoodId'])).toEqual({
      phone: null,
      neighborhoodId: 2,
    });
  });

  it('manda null en la pareja que no corresponde y no manda los campos viejos', () => {
    const studying = {
      ...values,
      occupationStatus: 'STUDYING',
      studyPlace: 'Uninorte',
      studySince: '2025-02-01',
      workPlace: 'Viejo',
    } as const;
    expect(toCampaignDataUpdate(studying, OCCUPATION)).toEqual({
      occupationStatus: 'STUDYING',
      studyPlace: 'Uninorte',
      studySince: '2025-02-01',
      workPlace: null,
      workSince: null,
    });
  });
});

describe('asksOnlyOccupation', () => {
  it('reconoce los campos de estudio y trabajo', () => {
    expect(asksOnlyOccupation(OCCUPATION)).toBe(true);
    expect(asksOnlyOccupation([...OCCUPATION, 'phone'])).toBe(false);
    expect(asksOnlyOccupation([])).toBe(false);
  });
});
