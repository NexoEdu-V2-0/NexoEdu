import { describe, expect, it } from 'vitest';
import type { EligibleCampaignRow } from './eligibility.repository';
import {
  applyCampaignData,
  findCampaignDataErrors,
  sentFields,
  toMyCampaignCard,
  type CampaignStudentData,
} from './my-campaigns.rules';

const today = '2026-12-17';

const student: CampaignStudentData = {
  email: 'ana@example.test',
  phone: null,
  address: 'Calle 1',
  localityId: 1,
  neighborhoodId: 10,
  occupationStatus: null,
  occupationPlace: null,
  occupationSince: null,
};

describe('sentFields', () => {
  it('cuenta los null (borrar) pero no los undefined (no se mandó)', () => {
    expect(sentFields({ phone: null, address: undefined, localityId: 2 })).toEqual([
      'phone',
      'localityId',
    ]);
    expect(sentFields({})).toEqual([]);
  });
});

describe('findCampaignDataErrors', () => {
  it('rechaza cada campo que la campaña no pide', () => {
    expect(findCampaignDataErrors({ phone: '1', email: 'a@b.co' }, ['phone'], today)).toEqual([
      { field: 'email', message: 'Esta campaña no pide actualizar este dato.' },
    ]);
  });

  it('un cuerpo vacío siempre vale (confirma que nada cambió)', () => {
    expect(findCampaignDataErrors({}, [], today)).toEqual([]);
  });

  it('la fecha de ocupación puede ser hoy pero no mañana', () => {
    const allowed = ['occupationSince'];
    expect(findCampaignDataErrors({ occupationSince: today }, allowed, today)).toEqual([]);
    expect(findCampaignDataErrors({ occupationSince: '2026-12-18' }, allowed, today)).toEqual([
      { field: 'occupationSince', message: 'La fecha no puede ser futura.' },
    ]);
  });
});

describe('applyCampaignData', () => {
  it('cambia solo lo enviado y normaliza correo y textos', () => {
    const after = applyCampaignData(student, {
      email: '  Ana.Nueva@Example.TEST ',
      phone: ' 300 ',
      address: '   ',
    });
    expect(after).toEqual({
      ...student,
      email: 'ana.nueva@example.test',
      phone: '300',
      address: null,
    });
  });

  it('guarda la ocupación con la fecha como medianoche UTC', () => {
    const after = applyCampaignData(student, {
      occupationStatus: 'WORKING',
      occupationPlace: 'Empresa',
      occupationSince: '2026-02-01',
    });
    expect(after).toMatchObject({
      occupationStatus: 'WORKING',
      occupationPlace: 'Empresa',
      occupationSince: new Date('2026-02-01T00:00:00Z'),
    });
  });

  it('no modifica el objeto original', () => {
    applyCampaignData(student, { phone: '1' });
    expect(student.phone).toBeNull();
  });
});

describe('toMyCampaignCard', () => {
  it('ordena los campos como el contrato y deja la portada en null', () => {
    const row: EligibleCampaignRow = {
      origin: 'DISTRICT',
      id: 'c1',
      title: 'Distrital',
      description: 'x',
      startsAt: new Date('2026-12-01T05:00:00Z'),
      endsAt: null,
      isSystemCampaign: false,
      fieldsToUpdate: ['neighborhoodId', 'phone', 'email'],
      imageKey: 'algo.jpg',
      enrollmentStatus: null,
    };
    expect(toMyCampaignCard(row)).toEqual({
      origin: 'DISTRICT',
      id: 'c1',
      title: 'Distrital',
      description: 'x',
      startsAt: '2026-12-01T05:00:00.000Z',
      endsAt: null,
      isSystemCampaign: false,
      fieldsToUpdate: ['email', 'phone', 'neighborhoodId'],
      imageUrl: null,
      enrollmentStatus: null,
    });
  });
});
