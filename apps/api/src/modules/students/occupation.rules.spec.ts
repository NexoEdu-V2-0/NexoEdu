import { describe, expect, it } from 'vitest';
import {
  applyOccupation,
  findOccupationErrors,
  legacyOccupation,
  occupationToday,
  splitLegacyOccupation,
} from './occupation.rules';

const TODAY = '2026-12-22';
const fieldsWithError = (input: Parameters<typeof findOccupationErrors>[0]) =>
  findOccupationErrors(input, TODAY).map((error) => error.field);

const pairs = {
  studyPlace: 'Universidad',
  studySince: '2026-02-01',
  workPlace: 'Empresa',
  workSince: '2026-03-01',
};

describe('findOccupationErrors', () => {
  it('acepta NEITHER sin datos, con null o con un lugar en blanco', () => {
    expect(fieldsWithError({ status: 'NEITHER' })).toEqual([]);
    expect(fieldsWithError({ status: 'NEITHER', place: null, since: null })).toEqual([]);
    expect(fieldsWithError({ status: 'NEITHER', place: '   ' })).toEqual([]);
    expect(fieldsWithError({ status: 'NEITHER', studyPlace: '  ', workSince: null })).toEqual([]);
  });

  it('acepta en cada estado solo su pareja', () => {
    expect(fieldsWithError({ status: 'BOTH', ...pairs })).toEqual([]);
    expect(fieldsWithError({ status: 'STUDYING', ...pairs })).toEqual(['workPlace', 'workSince']);
    expect(fieldsWithError({ status: 'WORKING', ...pairs })).toEqual(['studyPlace', 'studySince']);
    expect(fieldsWithError({ status: 'NEITHER', ...pairs })).toEqual([
      'studyPlace',
      'studySince',
      'workPlace',
      'workSince',
    ]);
  });

  it('en las dos parejas acepta la fecha de hoy y rechaza la de mañana', () => {
    expect(fieldsWithError({ status: 'BOTH', studySince: TODAY, workSince: TODAY })).toEqual([]);
    expect(
      fieldsWithError({ status: 'BOTH', studySince: '2026-12-23', workSince: '2026-12-23' }),
    ).toEqual(['studySince', 'workSince']);
  });

  it('con el formulario viejo pone el error en el campo que llegó', () => {
    expect(fieldsWithError({ status: 'NEITHER', place: 'SENA', since: '2026-01-01' })).toEqual([
      'place',
      'since',
    ]);
    expect(fieldsWithError({ status: 'BOTH', since: '2026-12-23' })).toEqual(['since']);
    expect(fieldsWithError({ status: 'WORKING', since: TODAY })).toEqual([]);
  });

  it('con campos nuevos ignora los viejos', () => {
    expect(
      fieldsWithError({ status: 'WORKING', workPlace: 'Empresa', since: '2999-01-01' }),
    ).toEqual([]);
  });
});

describe('splitLegacyOccupation', () => {
  it('reparte según el estado', () => {
    expect(splitLegacyOccupation('STUDYING', 'SENA', null)).toEqual({
      studyPlace: 'SENA',
      studySince: null,
    });
    expect(splitLegacyOccupation('WORKING', 'Puerto', undefined)).toEqual({
      workPlace: 'Puerto',
      workSince: undefined,
    });
    expect(splitLegacyOccupation('NEITHER', 'SENA', '2026-01-01')).toEqual({});
  });
});

describe('applyOccupation', () => {
  it('guarda las dos parejas, recorta los lugares y convierte las fechas', () => {
    expect(applyOccupation({ status: 'BOTH', ...pairs, studyPlace: '  Universidad  ' })).toEqual({
      occupationStatus: 'BOTH',
      studyPlace: 'Universidad',
      studySince: new Date('2026-02-01'),
      workPlace: 'Empresa',
      workSince: new Date('2026-03-01'),
    });
  });

  it('con BOTH y el formulario viejo llena las dos parejas', () => {
    expect(
      applyOccupation({ status: 'BOTH', place: 'Universidad', since: '2026-02-01' }),
    ).toMatchObject({
      studyPlace: 'Universidad',
      studySince: new Date('2026-02-01'),
      workPlace: 'Universidad',
      workSince: new Date('2026-02-01'),
    });
  });

  it('deja en null lo que no llega o llega vacío', () => {
    expect(applyOccupation({ status: 'STUDYING', studyPlace: '' })).toEqual({
      occupationStatus: 'STUDYING',
      studyPlace: null,
      studySince: null,
      workPlace: null,
      workSince: null,
    });
  });
});

describe('legacyOccupation', () => {
  const empty = { studyPlace: null, studySince: null, workPlace: null, workSince: null };
  const since = new Date('2026-03-01');

  it('prefiere la pareja de estudio completa', () => {
    expect(
      legacyOccupation({ ...empty, studyPlace: 'SENA', workPlace: 'Puerto', workSince: since }),
    ).toEqual({ occupationPlace: 'SENA', occupationSince: null });
  });

  it('usa la de trabajo si no hay estudio', () => {
    expect(legacyOccupation({ ...empty, workPlace: 'Puerto', workSince: since })).toEqual({
      occupationPlace: 'Puerto',
      occupationSince: since,
    });
  });
});

describe('occupationToday', () => {
  it('usa el día de Bogotá aunque en UTC ya sea el siguiente', () => {
    expect(occupationToday(new Date('2026-12-23T03:00:00Z'))).toBe('2026-12-22');
  });
});
