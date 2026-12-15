import { describe, expect, it } from 'vitest';
import { findStudentCreationErrors } from './student-creation.rules';

describe('Reglas de alta de estudiante', () => {
  const now = new Date('2026-12-16T02:00:00Z');

  it.each([
    ['2022-12-15', true],
    ['2022-12-16', false],
    ['2000-12-16', true],
    ['2000-12-15', false],
    ['2026-12-16', false],
  ])('verifica la edad para %s con la fecha de Bogotá', (birthDate, valid) => {
    const errors = findStudentCreationErrors({ birthDate, gradeCode: '11' }, now);
    expect(errors.length === 0).toBe(valid);
  });

  it('acepta la marca en grado 11 y la rechaza en otros grados', () => {
    const input = { birthDate: '2010-10-01', readyToGraduate: true };
    expect(findStudentCreationErrors({ ...input, gradeCode: '11' }, now)).toEqual([]);
    expect(findStudentCreationErrors({ ...input, gradeCode: '10' }, now)).toMatchObject([
      { field: 'readyToGraduate' },
    ]);
  });
});
