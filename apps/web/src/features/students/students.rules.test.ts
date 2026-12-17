import { describe, expect, it } from 'vitest';
import {
  ageInYears,
  buildAcademicUpdate,
  toAcademicForm,
  fieldErrorsFrom,
  formatDate,
  parseStudentListParams,
  toStudentListQuery,
  updatedAgoLabel,
} from './students.rules';
import type { StudentDetail } from '@nexoedu/shared';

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

describe('parseStudentListParams', () => {
  it('sin filtros pide solo página y tamaño', () => {
    const params = parseStudentListParams(new URLSearchParams());
    expect(toStudentListQuery(params)).toBe('page=1&pageSize=20');
  });

  it('ignora valores que la API rechazaría', () => {
    const search = new URLSearchParams('page=-1&status=X&freshness=BLUE&grade=9&search=%20Ana%20');
    expect(parseStudentListParams(search)).toEqual({
      page: 1,
      pageSize: 20,
      grade: '9',
      search: 'Ana',
    });
  });
});

describe('fechas', () => {
  const now = new Date('2026-12-16T15:00:00.000Z');

  it('cuenta días de Bogotá', () => {
    expect(updatedAgoLabel(null, now)).toBe('Nunca se ha actualizado');
    expect(updatedAgoLabel('2026-12-16T06:00:00.000Z', now)).toBe('Actualizado hoy');
    // En Bogotá todavía era el 15.
    expect(updatedAgoLabel('2026-12-16T03:00:00.000Z', now)).toBe('Hace 1 día');
  });

  it('formatea sin correr el día', () => {
    expect(formatDate('2009-03-14')).toBe('14/03/2009');
    expect(formatDate('2026-08-18T03:00:00.000Z')).toBe('17/08/2026');
  });
});

describe('buildAcademicUpdate', () => {
  const student = {
    gradeCode: '11',
    groupName: 'A',
    status: 'ACTIVE',
    readyToGraduate: true,
  } as StudentDetail;
  const form = toAcademicForm(student);

  it('sin cambios no hay petición', () => {
    expect(buildAcademicUpdate(student, form)).toBeNull();
  });

  it('al salir de 11 desmarca "por graduarse" en la misma petición', () => {
    expect(buildAcademicUpdate(student, { ...form, gradeCode: '10' })).toEqual({
      gradeCode: '10',
      readyToGraduate: false,
    });
  });

  it('un grupo vacío va como null', () => {
    expect(buildAcademicUpdate(student, { ...form, groupName: '  ' })).toEqual({
      groupName: null,
    });
  });

  it('no manda el estado de un egresado', () => {
    const alumni = { ...student, status: 'ALUMNI' } as StudentDetail;
    expect(buildAcademicUpdate(alumni, { ...form, status: 'ACTIVE' })).toBeNull();
  });
});
