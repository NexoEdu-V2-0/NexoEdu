import type { StudentListItem } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import { canSelectToGraduate, graduatedMessage, toGraduationResult } from './graduation.rules';

function student(id: string, overrides: Partial<StudentListItem> = {}) {
  return {
    id,
    firstNames: `Nombre${id}`,
    lastNames: 'Ruiz',
    gradeCode: '11',
    status: 'ACTIVE',
    ...overrides,
  } as StudentListItem;
}

describe('graduación', () => {
  it('solo deja elegir activos de grado 11', () => {
    expect(canSelectToGraduate(student('1'))).toBe(true);
    expect(canSelectToGraduate(student('1', { gradeCode: '10' }))).toBe(false);
    expect(canSelectToGraduate(student('1', { status: 'ALUMNI' }))).toBe(false);
  });

  it('separa a los que pasaron de los omitidos', () => {
    const result = toGraduationResult([student('1'), student('2')], {
      graduated: 1,
      skipped: [{ studentId: '2', reason: 'NOT_READY_TO_GRADUATE' }],
    });
    expect(result.graduated.map(({ id }) => id)).toEqual(['1']);
    expect(result.skipped).toEqual([
      { student: student('2'), reason: 'no está marcado para graduarse.' },
    ]);
  });

  it('nombra hasta tres y resume el resto', () => {
    expect(graduatedMessage([student('1')])).toBe('Nombre1 Ruiz ya aparece en Egresados.');
    expect(graduatedMessage(['1', '2', '3', '4'].map((id) => student(id)))).toBe(
      'Nombre1 Ruiz, Nombre2 Ruiz y 2 más ya aparecen en Egresados.',
    );
  });
});
