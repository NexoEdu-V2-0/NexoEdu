import { describe, expect, it } from 'vitest';
import { applyOccupation, findOccupationErrors, occupationToday } from './occupation.rules';

const TODAY = '2026-12-22';
const fieldsWithError = (input: Parameters<typeof findOccupationErrors>[0]) =>
  findOccupationErrors(input, TODAY).map((error) => error.field);

describe('findOccupationErrors', () => {
  it('acepta NEITHER sin datos, con null o con un lugar en blanco', () => {
    expect(fieldsWithError({ status: 'NEITHER' })).toEqual([]);
    expect(fieldsWithError({ status: 'NEITHER', place: null, since: null })).toEqual([]);
    expect(fieldsWithError({ status: 'NEITHER', place: '   ' })).toEqual([]);
  });

  it('rechaza lugar o fecha con NEITHER', () => {
    expect(fieldsWithError({ status: 'NEITHER', place: 'SENA', since: '2026-01-01' })).toEqual([
      'place',
      'since',
    ]);
  });

  it('acepta la fecha de hoy y rechaza la de mañana', () => {
    expect(fieldsWithError({ status: 'WORKING', since: TODAY })).toEqual([]);
    expect(fieldsWithError({ status: 'WORKING', since: '2026-12-23' })).toEqual(['since']);
  });
});

describe('applyOccupation', () => {
  it('recorta el lugar y convierte la fecha', () => {
    expect(
      applyOccupation({ status: 'BOTH', place: '  Universidad  ', since: '2026-02-01' }),
    ).toEqual({
      occupationStatus: 'BOTH',
      occupationPlace: 'Universidad',
      occupationSince: new Date('2026-02-01'),
    });
  });

  it('deja en null lo que no llega o llega vacío', () => {
    expect(applyOccupation({ status: 'STUDYING', place: '' })).toEqual({
      occupationStatus: 'STUDYING',
      occupationPlace: null,
      occupationSince: null,
    });
  });
});

describe('occupationToday', () => {
  it('usa el día de Bogotá aunque en UTC ya sea el siguiente', () => {
    expect(occupationToday(new Date('2026-12-23T03:00:00Z'))).toBe('2026-12-22');
  });
});
