import type { CampaignFollowUpStudent } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import { buildFollowUpCsv, pageSlices, percentUpdated } from './follow-up.rules';

describe('percentUpdated', () => {
  it.each([
    [0, 0, 0],
    [0, 10, 0],
    [1, 3, 33.3],
    [2, 3, 66.7],
    [10, 10, 100],
  ])('%i de %i es %d %%', (updated, eligible, expected) => {
    expect(percentUpdated(updated, eligible)).toBe(expected);
  });
});

describe('pageSlices', () => {
  it('un solo colegio es skip y take normales', () => {
    expect(pageSlices([45], 2, 20)).toEqual([{ index: 0, skip: 20, take: 20 }]);
    expect(pageSlices([45], 3, 20)).toEqual([{ index: 0, skip: 40, take: 5 }]);
  });

  it('una página puede quedar entre dos colegios', () => {
    expect(pageSlices([30, 50], 2, 25)).toEqual([
      { index: 0, skip: 25, take: 5 },
      { index: 1, skip: 0, take: 20 },
    ]);
  });

  it('se salta los colegios sin estudiantes y los que quedan antes de la página', () => {
    expect(pageSlices([10, 0, 10, 10], 2, 10)).toEqual([{ index: 2, skip: 0, take: 10 }]);
  });

  it('una página después del final no consulta nada', () => {
    expect(pageSlices([5, 5], 3, 10)).toEqual([]);
  });
});

describe('buildFollowUpCsv', () => {
  const row: CampaignFollowUpStudent = {
    studentId: 'a',
    firstNames: '=HYPERLINK("x")',
    lastNames: 'Pérez, Gómez',
    gradeCode: '11',
    groupName: null,
    schoolName: null,
    enrollmentStatus: 'UPDATED',
    enrolledAt: '2026-12-01T15:00:00.000Z',
    // 11 p. m. del 2 de diciembre en Bogotá: ya es 3 de diciembre en UTC.
    enrollmentUpdatedAt: '2026-12-03T04:00:00.000Z',
  };

  it('escapa fórmulas y comas, y pone las fechas en el día de Bogotá', () => {
    const lines = buildFollowUpCsv([row], 'Colegio A').split('\r\n');
    expect(lines[0]).toBe(
      'colegio,apellidos,nombres,grado,grupo,estado,inscripcion,ultima_actualizacion',
    );
    expect(lines[1]).toBe(
      'Colegio A,"Pérez, Gómez","\'=HYPERLINK(""x"")",11,,Actualizó,2026-12-01,2026-12-02',
    );
    expect(lines[2]).toBe('');
  });

  it('describe a quien no se ha inscrito y usa el colegio de la fila en distritales', () => {
    const missing = {
      ...row,
      firstNames: 'Ana',
      schoolName: 'Colegio B',
      enrollmentStatus: null,
      enrolledAt: null,
      enrollmentUpdatedAt: null,
    };
    expect(buildFollowUpCsv([missing]).split('\r\n')[1]).toBe(
      'Colegio B,"Pérez, Gómez",Ana,11,,Sin inscribirse,,',
    );
  });
});
