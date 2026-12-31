import { describe, expect, it } from 'vitest';
import { occupationPairs, occupationSchema, toOccupationRequest } from './occupation.rules';

const schema = occupationSchema('2026-12-22');

const EMPTY = { studyPlace: '', studySince: '', workPlace: '', workSince: '' };

function messages(value: Parameters<typeof schema.safeParse>[0]) {
  return schema.safeParse(value).error?.issues.map((issue) => issue.message);
}

describe('occupationSchema', () => {
  it('acepta lugares y fechas vacíos, y la fecha de hoy', () => {
    expect(messages({ ...EMPTY, status: 'WORKING' })).toBeUndefined();
    expect(messages({ ...EMPTY, status: 'WORKING', workSince: '2026-12-22' })).toBeUndefined();
    expect(messages({ ...EMPTY, status: 'BOTH', studyPlace: 'a'.repeat(150) })).toBeUndefined();
  });

  it('avisa sin opción, con lugar largo y con fecha futura', () => {
    expect(messages({ ...EMPTY, status: '' })).toEqual(['Elige una opción.']);
    expect(
      messages({
        ...EMPTY,
        status: 'BOTH',
        studyPlace: 'a'.repeat(151),
        workSince: '2026-12-23',
      }),
    ).toEqual(['Escribe máximo 150 caracteres (llevas 151).', 'La fecha no puede ser futura.']);
  });

  it('no revisa la pareja que no se ve', () => {
    expect(messages({ ...EMPTY, status: 'STUDYING', workSince: '2026-12-23' })).toBeUndefined();
  });
});

describe('toOccupationRequest', () => {
  const form = {
    status: 'BOTH',
    studyPlace: ' Uninorte ',
    studySince: '2025-02-01',
    workPlace: 'Éxito',
    workSince: '',
  } as const;

  it('manda las dos parejas, con null en lo vacío', () => {
    expect(toOccupationRequest('BOTH', form)).toEqual({
      status: 'BOTH',
      studyPlace: 'Uninorte',
      studySince: '2025-02-01',
      workPlace: 'Éxito',
      workSince: null,
    });
  });

  it('manda null en la pareja que no corresponde, y en todo si es "Ninguna"', () => {
    expect(toOccupationRequest('WORKING', form)).toEqual({
      status: 'WORKING',
      studyPlace: null,
      studySince: null,
      workPlace: 'Éxito',
      workSince: null,
    });
    expect(toOccupationRequest('NEITHER', form)).toEqual({
      status: 'NEITHER',
      studyPlace: null,
      studySince: null,
      workPlace: null,
      workSince: null,
    });
  });
});

describe('occupationPairs', () => {
  it('pide las parejas según la situación', () => {
    const places = (status: Parameters<typeof occupationPairs>[0]) =>
      occupationPairs(status).map(({ place }) => place);
    expect(places('STUDYING')).toEqual(['studyPlace']);
    expect(places('WORKING')).toEqual(['workPlace']);
    expect(places('BOTH')).toEqual(['studyPlace', 'workPlace']);
    expect(places('NEITHER')).toEqual([]);
    expect(places('')).toEqual([]);
  });
});
