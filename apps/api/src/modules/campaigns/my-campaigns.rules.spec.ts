import { describe, expect, it } from 'vitest';
import type { EligibleCampaignRow } from './eligibility.repository';
import {
  applyCampaignData,
  findCampaignDataErrors,
  historyFields,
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
  studyPlace: null,
  studySince: null,
  workPlace: null,
  workSince: null,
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
  const occupation = [
    'occupationStatus',
    'occupationPlace',
    'occupationSince',
    'studyPlace',
    'studySince',
    'workPlace',
    'workSince',
  ];
  const fieldsWithError = (
    input: Parameters<typeof findCampaignDataErrors>[0],
    status: CampaignStudentData['occupationStatus'] = null,
  ) => findCampaignDataErrors(input, occupation, status, today).map((error) => error.field);

  it('rechaza cada campo que la campaña no pide', () => {
    expect(findCampaignDataErrors({ phone: '1', email: 'a@b.co' }, ['phone'], null, today)).toEqual(
      [{ field: 'email', message: 'Esta campaña no pide actualizar este dato.' }],
    );
  });

  it('un cuerpo vacío siempre vale (confirma que nada cambió)', () => {
    expect(findCampaignDataErrors({}, [], 'BOTH', today)).toEqual([]);
  });

  it('las fechas de ocupación pueden ser hoy pero no mañana', () => {
    expect(fieldsWithError({ studySince: today, workSince: today }, 'BOTH')).toEqual([]);
    expect(fieldsWithError({ workSince: '2026-12-18' }, 'WORKING')).toEqual(['workSince']);
    expect(fieldsWithError({ occupationSince: '2026-12-18' }, 'BOTH')).toEqual(['occupationSince']);
  });

  it('valida la pareja contra el estado enviado o, si no llega, el actual', () => {
    expect(fieldsWithError({ workPlace: 'Empresa' }, 'STUDYING')).toEqual(['workPlace']);
    expect(
      fieldsWithError({ occupationStatus: 'WORKING', workPlace: 'Empresa' }, 'STUDYING'),
    ).toEqual([]);
    expect(fieldsWithError({ studyPlace: 'SENA' })).toEqual(['studyPlace']);
  });

  it('con el formulario viejo y NEITHER marca el campo que llegó', () => {
    expect(
      fieldsWithError({ occupationStatus: 'NEITHER', occupationPlace: 'Empresa' }, 'WORKING'),
    ).toEqual(['occupationPlace']);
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

  const both: CampaignStudentData = {
    ...student,
    occupationStatus: 'BOTH',
    studyPlace: 'SENA',
    studySince: new Date('2026-01-01'),
    workPlace: 'Puerto',
    workSince: new Date('2026-03-01'),
  };

  it('guarda la ocupación con la fecha como medianoche UTC', () => {
    const after = applyCampaignData(student, {
      occupationStatus: 'WORKING',
      workPlace: 'Empresa',
      workSince: '2026-02-01',
    });
    expect(after).toMatchObject({
      occupationStatus: 'WORKING',
      studyPlace: null,
      workPlace: 'Empresa',
      workSince: new Date('2026-02-01T00:00:00Z'),
    });
  });

  it('reparte el formulario viejo según el estado que queda', () => {
    const after = applyCampaignData(student, {
      occupationStatus: 'BOTH',
      occupationPlace: 'Universidad',
      occupationSince: '2026-02-01',
    });
    expect(after).toMatchObject({
      studyPlace: 'Universidad',
      studySince: new Date('2026-02-01'),
      workPlace: 'Universidad',
      workSince: new Date('2026-02-01'),
    });
    expect(applyCampaignData(both, { occupationPlace: 'Nuevo' })).toEqual({
      ...both,
      studyPlace: 'Nuevo',
      workPlace: 'Nuevo',
    });
  });

  it('al cambiar de estado vacía la pareja que ya no corresponde', () => {
    expect(applyCampaignData(both, { occupationStatus: 'WORKING' })).toEqual({
      ...both,
      occupationStatus: 'WORKING',
      studyPlace: null,
      studySince: null,
    });
  });

  it('no modifica el objeto original', () => {
    applyCampaignData(student, { phone: '1' });
    expect(student.phone).toBeNull();
  });
});

describe('historyFields', () => {
  it('cambia los campos viejos por el grupo de estudio y trabajo', () => {
    expect(historyFields({ phone: '1', occupationPlace: 'SENA' })).toEqual([
      'phone',
      'occupationStatus',
      'studyPlace',
      'studySince',
      'workPlace',
      'workSince',
    ]);
    expect(historyFields({ phone: '1' })).toEqual(['phone']);
  });
});

describe('toMyCampaignCard', () => {
  it('ordena los campos como el contrato y deja la portada en null', () => {
    const row: EligibleCampaignRow = {
      origin: 'DISTRICT',
      id: 'c1',
      title: 'Distrital',
      description: 'x',
      category: 'DATA_UPDATE',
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
      category: 'DATA_UPDATE',
      startsAt: '2026-12-01T05:00:00.000Z',
      endsAt: null,
      isSystemCampaign: false,
      fieldsToUpdate: ['email', 'phone', 'neighborhoodId'],
      imageUrl: null,
      enrollmentStatus: null,
    });
  });
});
