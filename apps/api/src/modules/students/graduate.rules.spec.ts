import { describe, expect, it } from 'vitest';
import { findSkipReason, splitGraduation, type GraduationCandidate } from './graduate.rules';

const ready: GraduationCandidate = { status: 'ACTIVE', gradeCode: '11', readyToGraduate: true };

describe('findSkipReason', () => {
  it('deja graduar a un activo de grado 11 marcado por graduarse', () => {
    expect(findSkipReason(ready)).toBeNull();
  });

  it.each<[string, GraduationCandidate | null, string]>([
    ['no existe', null, 'NOT_FOUND'],
    ['ya es egresado', { ...ready, status: 'ALUMNI' }, 'ALREADY_ALUMNI'],
    ['está inactivo', { ...ready, status: 'INACTIVE' }, 'INACTIVE'],
    ['está en grado 10', { ...ready, gradeCode: '10' }, 'NOT_GRADE_11'],
    ['no está marcado', { ...ready, readyToGraduate: false }, 'NOT_READY_TO_GRADUATE'],
    [
      'egresado gana sobre el grado',
      { status: 'ALUMNI', gradeCode: '10', readyToGraduate: false },
      'ALREADY_ALUMNI',
    ],
    [
      'inactivo gana sobre la marca',
      { ...ready, status: 'INACTIVE', readyToGraduate: false },
      'INACTIVE',
    ],
    [
      'el grado gana sobre la marca',
      { ...ready, gradeCode: '10', readyToGraduate: false },
      'NOT_GRADE_11',
    ],
  ])('%s', (_case, student, reason) => {
    expect(findSkipReason(student)).toBe(reason);
  });
});

describe('splitGraduation', () => {
  it('separa conservando el orden de los ids pedidos, no el de las filas', () => {
    const rows = [
      { id: 'c', ...ready },
      { id: 'b', ...ready, gradeCode: '9' },
      { id: 'a', ...ready },
    ];
    expect(splitGraduation(['a', 'x', 'b', 'c'], rows)).toEqual({
      toGraduate: ['a', 'c'],
      skipped: [
        { studentId: 'x', reason: 'NOT_FOUND' },
        { studentId: 'b', reason: 'NOT_GRADE_11' },
      ],
    });
  });

  it('encuentra un id pedido en mayúsculas', () => {
    expect(splitGraduation(['ABC'], [{ id: 'abc', ...ready }])).toEqual({
      toGraduate: ['abc'],
      skipped: [],
    });
  });

  it('sin filas, todos quedan como NOT_FOUND', () => {
    expect(splitGraduation(['a'], [])).toEqual({
      toGraduate: [],
      skipped: [{ studentId: 'a', reason: 'NOT_FOUND' }],
    });
  });
});
