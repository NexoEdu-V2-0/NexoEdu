import { ImportRowAction, ImportStatus } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import {
  chunk,
  findConfirmConflicts,
  isUniqueViolation,
  notConfirmableMessage,
  toComparableStudent,
  toNewStudentData,
  toUpdateData,
  type ConfirmRow,
  type ImportRowData,
} from './import-confirm.rules';

const TENANT = 'tenant-a';

function data(documentNumber: string, extra: Partial<ImportRowData> = {}): ImportRowData {
  return {
    documentTypeCode: 'TI',
    documentNumber,
    firstNames: 'Prueba',
    lastNames: 'Carga',
    birthDate: '2010-05-03',
    genderCode: 'F',
    email: `${documentNumber.toLowerCase()}@example.test`,
    phone: null,
    address: null,
    localityName: 'Norte',
    neighborhoodName: 'Abajo',
    localityId: 1,
    neighborhoodId: 2,
    gradeCode: '11',
    groupName: null,
    readyToGraduate: false,
    ...extra,
  };
}

const row = (rowNumber: number, action: ImportRowAction, documentNumber: string): ConfirmRow => ({
  rowNumber,
  action,
  data: data(documentNumber),
});

describe('findConfirmConflicts', () => {
  it('no hay conflictos si todo sigue como al validar', () => {
    const rows = [row(2, 'CREATE', 'A1'), row(3, 'UPDATE', 'B1')];
    const documents = [{ documentNumber: 'B1', tenantId: TENANT, userId: 'u1' }];
    expect(findConfirmConflicts(rows, documents, [], TENANT)).toEqual([]);
  });

  it('un lote sin filas de un tipo no falla', () => {
    expect(findConfirmConflicts([], [], [], TENANT)).toEqual([]);
    expect(findConfirmConflicts([row(2, 'CREATE', 'A1')], [], [], TENANT)).toEqual([]);
  });

  it('CREATE falla si su documento ya existe en este colegio o en otro', () => {
    const rows = [row(2, 'CREATE', 'A1'), row(3, 'CREATE', 'A2'), row(4, 'CREATE', 'A3')];
    const documents = [
      { documentNumber: 'A1', tenantId: TENANT, userId: 'u1' },
      { documentNumber: 'A3', tenantId: 'tenant-b', userId: 'u3' },
    ];
    expect(findConfirmConflicts(rows, documents, [], TENANT)).toEqual([2, 4]);
  });

  it('CREATE falla si su correo ya lo usa una cuenta, sin importar mayúsculas', () => {
    const rows = [row(2, 'CREATE', 'A1'), row(3, 'CREATE', 'A2')];
    const emails = [{ email: 'A2@Example.test', userId: 'u2' }];
    expect(findConfirmConflicts(rows, [], emails, TENANT)).toEqual([3]);
  });

  it('UPDATE falla si su documento ya no está en este colegio', () => {
    const rows = [row(2, 'UPDATE', 'B1'), row(3, 'UPDATE', 'B2'), row(4, 'UPDATE', 'B3')];
    const documents = [
      { documentNumber: 'B1', tenantId: TENANT, userId: 'u1' },
      // B2 no existe y B3 ahora es de otro colegio.
      { documentNumber: 'B3', tenantId: 'tenant-b', userId: 'u3' },
    ];
    expect(findConfirmConflicts(rows, documents, [], TENANT)).toEqual([3, 4]);
  });

  it('el correo de una fila UPDATE no cuenta, porque su cuenta ya lo tiene', () => {
    const rows = [row(2, 'UPDATE', 'B1')];
    const documents = [{ documentNumber: 'B1', tenantId: TENANT, userId: 'u1' }];
    const emails = [{ email: 'b1@example.test', userId: 'u1' }];
    expect(findConfirmConflicts(rows, documents, emails, TENANT)).toEqual([]);
  });

  it('un retirado se puede matricular (CREATE) pero ya no actualizar (UPDATE)', () => {
    const documents = ['A1', 'A2'].map((documentNumber) => ({
      documentNumber,
      tenantId: TENANT,
      userId: documentNumber,
      released: {
        documentTypeCode: 'TI',
        birthDate: '2010-05-03',
        accountEmail: 'a1@example.test',
        pendingActivation: false,
      },
    }));
    const emails = [{ email: 'a1@example.test', userId: 'A1' }];
    const rows = [row(2, 'CREATE', 'A1'), row(3, 'UPDATE', 'A2')];
    expect(findConfirmConflicts(rows, documents, emails, TENANT)).toEqual([3]);
  });
});

describe('toUpdateData', () => {
  it('trae todos los campos menos correo, tipo de documento y documento', () => {
    const update = toUpdateData(data('B1', { phone: '300', groupName: '11A' }));
    expect(update).toEqual({
      firstNames: 'Prueba',
      lastNames: 'Carga',
      birthDate: '2010-05-03',
      genderCode: 'F',
      phone: '300',
      address: null,
      localityId: 1,
      neighborhoodId: 2,
      gradeCode: '11',
      groupName: '11A',
      readyToGraduate: false,
    });
    expect(update).not.toHaveProperty('email');
    expect(update).not.toHaveProperty('documentNumber');
    expect(update).not.toHaveProperty('documentTypeCode');
  });

  it('falla si falta la localidad o el barrio', () => {
    expect(() => toUpdateData(data('B1', { localityId: null }))).toThrow();
    expect(() => toUpdateData(data('B1', { neighborhoodId: null }))).toThrow();
  });
});

describe('toNewStudentData', () => {
  it('arma el estudiante con sus ids, la fecha en UTC y data_updated_at', () => {
    const now = new Date('2026-12-20T15:00:00Z');
    const student = toNewStudentData(data('A1'), { studentId: 's1', userId: 'u1' }, now);
    expect(student).toMatchObject({
      id: 's1',
      userId: 'u1',
      documentNumber: 'A1',
      email: 'a1@example.test',
      dataUpdatedAt: now,
    });
    expect(student.birthDate.toISOString()).toBe('2010-05-03T00:00:00.000Z');
  });
});

describe('toComparableStudent', () => {
  it('pasa la fecha de nacimiento a YYYY-MM-DD', () => {
    const update = toUpdateData(data('B1'));
    const stored = { ...update, birthDate: new Date('2010-05-03') };
    expect(toComparableStudent(stored)).toEqual(update);
  });
});

describe('chunk', () => {
  it('reparte en bloques y conserva el orden', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it('una lista vacía no genera bloques y una exacta no deja uno vacío', () => {
    expect(chunk([], 500)).toEqual([]);
    expect(chunk([1, 2], 2)).toEqual([[1, 2]]);
  });
});

describe('notConfirmableMessage', () => {
  it('tiene un mensaje distinto para cada estado', () => {
    const states = [
      ImportStatus.IMPORTED,
      ImportStatus.INVALID,
      ImportStatus.IMPORTING,
      ImportStatus.FAILED,
    ];
    const messages = states.map(notConfirmableMessage);
    expect(new Set(messages).size).toBe(4);
  });
});

describe('isUniqueViolation', () => {
  it('reconoce P2002 y el error del adaptador de PostgreSQL', () => {
    expect(isUniqueViolation({ code: 'P2002' })).toBe(true);
    expect(
      isUniqueViolation({
        code: 'P2010',
        meta: { driverAdapterError: { cause: { kind: 'UniqueConstraintViolation' } } },
      }),
    ).toBe(true);
  });

  it('no confunde otros errores', () => {
    expect(isUniqueViolation(new Error('x'))).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation('P2002')).toBe(false);
  });
});
