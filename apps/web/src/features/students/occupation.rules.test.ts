import { describe, expect, it } from 'vitest';
import { occupationPlaceLabel, occupationSchema, toOccupationRequest } from './occupation.rules';

const schema = occupationSchema('2026-12-22');

function messages(value: Parameters<typeof schema.safeParse>[0]) {
  return schema.safeParse(value).error?.issues.map((issue) => issue.message);
}

describe('occupationSchema', () => {
  it('acepta lugar y fecha vacíos, y la fecha de hoy', () => {
    expect(messages({ status: 'WORKING', place: '', since: '' })).toBeUndefined();
    expect(messages({ status: 'WORKING', place: '', since: '2026-12-22' })).toBeUndefined();
    expect(messages({ status: 'BOTH', place: 'a'.repeat(150), since: '' })).toBeUndefined();
  });

  it('avisa sin opción, con lugar largo y con fecha futura', () => {
    expect(messages({ status: '', place: 'a'.repeat(151), since: '2026-12-23' })).toEqual([
      'Elige una opción.',
      'Escribe máximo 150 caracteres (llevas 151).',
      'La fecha no puede ser futura.',
    ]);
  });
});

describe('toOccupationRequest', () => {
  it('manda null en lo vacío, y en todo si es "Ninguna"', () => {
    const form = { status: 'WORKING', place: ' Éxito ', since: '' } as const;
    expect(toOccupationRequest('WORKING', form)).toEqual({
      status: 'WORKING',
      place: 'Éxito',
      since: null,
    });
    expect(toOccupationRequest('NEITHER', { ...form, since: '2026-03-01' })).toEqual({
      status: 'NEITHER',
      place: null,
      since: null,
    });
  });
});

describe('occupationPlaceLabel', () => {
  it('cambia con la opción', () => {
    expect(occupationPlaceLabel('STUDYING')).toBe('Dónde estudias');
    expect(occupationPlaceLabel('WORKING')).toBe('Dónde trabajas');
    expect(occupationPlaceLabel('BOTH')).toBe('Dónde estudias o trabajas');
  });
});
