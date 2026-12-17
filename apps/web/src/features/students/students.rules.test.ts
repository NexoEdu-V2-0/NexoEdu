import { describe, expect, it } from 'vitest';
import { ageInYears, fieldErrorsFrom } from './students.rules';

describe('ageInYears', () => {
  // 2026-12-16 en Bogotá.
  const now = new Date('2026-12-16T15:00:00.000Z');

  it('cuenta el cumpleaños de hoy', () => {
    expect(ageInYears('2022-12-16', now)).toBe(4);
    expect(ageInYears('2022-12-17', now)).toBe(3);
  });

  it('usa la fecha de Bogotá y no la UTC', () => {
    // En UTC ya es 17, en Bogotá todavía es 16.
    expect(ageInYears('2022-12-17', new Date('2026-12-17T02:00:00.000Z'))).toBe(3);
  });
});

describe('fieldErrorsFrom', () => {
  it('lee los errores por campo e ignora otras formas', () => {
    const details = [{ field: 'email', message: 'Ya existe.' }, { nada: 1 }, null];
    expect(fieldErrorsFrom(details)).toEqual([{ field: 'email', message: 'Ya existe.' }]);
    expect(fieldErrorsFrom(undefined)).toEqual([]);
  });
});
