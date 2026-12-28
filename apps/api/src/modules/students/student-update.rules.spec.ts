import { describe, expect, it } from 'vitest';
import {
  applyAcademicUpdate,
  findAcademicUpdateErrors,
  isEmptyAcademicUpdate,
  type AcademicData,
} from './student-update.rules';

type Student = AcademicData & { withdrawnAt: Date | null };

const ninth: Student = {
  gradeCode: '9',
  status: 'ACTIVE',
  groupName: '9A',
  readyToGraduate: false,
  withdrawnAt: null,
};
const eleventh: Student = { ...ninth, gradeCode: '11', readyToGraduate: true };
const alumni: Student = { ...eleventh, status: 'ALUMNI' };

describe('isEmptyAcademicUpdate', () => {
  it('un cuerpo sin campos está vacío', () => {
    expect(isEmptyAcademicUpdate({})).toBe(true);
  });

  it('borrar el grupo (null) sí es un cambio', () => {
    expect(isEmptyAcademicUpdate({ groupName: null })).toBe(false);
  });
});

describe('applyAcademicUpdate', () => {
  it('cambia solo lo que llega', () => {
    expect(applyAcademicUpdate(ninth, { gradeCode: '10' })).toEqual({
      gradeCode: '10',
      status: 'ACTIVE',
      groupName: '9A',
      readyToGraduate: false,
    });
  });

  it('un grupo null o vacío queda como null', () => {
    expect(applyAcademicUpdate(ninth, { groupName: null }).groupName).toBeNull();
    expect(applyAcademicUpdate(ninth, { groupName: '' }).groupName).toBeNull();
  });
});

describe('findAcademicUpdateErrors', () => {
  it.each([
    { current: ninth, status: 'INACTIVE' as const },
    { current: { ...ninth, status: 'INACTIVE' as const }, status: 'ACTIVE' as const },
  ])('permite pasar de $current.status a $status', ({ current, status }) => {
    expect(findAcademicUpdateErrors(current, { status })).toEqual([]);
  });

  it('no deja graduar desde aquí', () => {
    expect(findAcademicUpdateErrors(eleventh, { status: 'ALUMNI' })).toEqual([
      { field: 'status', message: expect.stringContaining('graduación') },
    ]);
  });

  it.each(['ACTIVE', 'INACTIVE'] as const)('un egresado no pasa a %s', (status) => {
    expect(findAcademicUpdateErrors(alumni, { status })).toEqual([
      { field: 'status', message: expect.any(String) },
    ]);
  });

  it('mandar el mismo estado de un egresado no es un error (el formulario manda todo)', () => {
    expect(findAcademicUpdateErrors(alumni, { status: 'ALUMNI', groupName: '11B' })).toEqual([]);
  });

  it('no deja activar a un retirado: tiene que volver a matricularse', () => {
    const withdrawn: Student = { ...ninth, status: 'INACTIVE', withdrawnAt: new Date() };
    expect(findAcademicUpdateErrors(withdrawn, { status: 'ACTIVE' })).toEqual([
      { field: 'status', message: expect.stringContaining('retirado') },
    ]);
    expect(findAcademicUpdateErrors(withdrawn, { groupName: '9B' })).toEqual([]);
  });

  it('no deja marcar para graduarse fuera de grado 11', () => {
    expect(findAcademicUpdateErrors(ninth, { readyToGraduate: true })).toEqual([
      { field: 'readyToGraduate', message: expect.any(String) },
    ]);
  });

  it('bajar de grado 11 con la marca puesta pide quitarla', () => {
    expect(findAcademicUpdateErrors(eleventh, { gradeCode: '10' })).toHaveLength(1);
    expect(findAcademicUpdateErrors(eleventh, { gradeCode: '10', readyToGraduate: false })).toEqual(
      [],
    );
  });

  it('subir a grado 11 y marcar en la misma petición sí se puede', () => {
    expect(findAcademicUpdateErrors(ninth, { gradeCode: '11', readyToGraduate: true })).toEqual([]);
  });
});
