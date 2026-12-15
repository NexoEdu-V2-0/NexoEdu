import { describe, expect, it } from 'vitest';
import { diffStudent, normalizeValue } from './student-history.rules';

interface Sample {
  phone: string | null;
  address: string | null;
  birthDate: Date;
  readyToGraduate: boolean;
  localityId: number;
  ignored: string;
}

const base: Sample = {
  phone: '3001112233',
  address: 'Calle 1',
  birthDate: new Date('2010-05-20T00:00:00.000Z'),
  readyToGraduate: false,
  localityId: 3,
  ignored: 'a',
};
const fields = ['phone', 'address', 'birthDate', 'readyToGraduate', 'localityId'] as const;

describe('normalizeValue', () => {
  it('trata null, undefined, vacío y solo espacios como null', () => {
    expect(normalizeValue(null)).toBeNull();
    expect(normalizeValue(undefined)).toBeNull();
    expect(normalizeValue('')).toBeNull();
    expect(normalizeValue('   ')).toBeNull();
  });

  it('pasa fechas a YYYY-MM-DD, y números y booleanos a texto', () => {
    expect(normalizeValue(new Date('2010-05-20T13:45:00.000Z'))).toBe('2010-05-20');
    expect(normalizeValue(7)).toBe('7');
    expect(normalizeValue(false)).toBe('false');
  });
});

describe('diffStudent', () => {
  it('devuelve [] si no hay cambios', () => {
    expect(diffStudent(base, { ...base }, fields)).toEqual([]);
  });

  it('devuelve un solo cambio con valor anterior y nuevo', () => {
    const result = diffStudent(base, { ...base, phone: '3009998877' }, fields);
    expect(result).toEqual([{ field: 'phone', oldValue: '3001112233', newValue: '3009998877' }]);
  });

  it('no marca cambio si la fecha es la misma en otro objeto Date', () => {
    const after = { ...base, birthDate: new Date('2010-05-20T00:00:00.000Z') };
    expect(diffStudent(base, after, fields)).toEqual([]);
  });

  it('marca la fecha cambiada como YYYY-MM-DD', () => {
    const after = { ...base, birthDate: new Date('2010-06-01T00:00:00.000Z') };
    expect(diffStudent(base, after, fields)).toEqual([
      { field: 'birthDate', oldValue: '2010-05-20', newValue: '2010-06-01' },
    ]);
  });

  it('considera igual null y texto vacío', () => {
    const before: Sample = { ...base, address: null };
    expect(diffStudent(before, { ...before, address: '' }, fields)).toEqual([]);
  });

  it('detecta null a valor y valor a null', () => {
    const before: Sample = { ...base, address: null };
    expect(diffStudent(before, { ...before, address: 'Carrera 5' }, fields)).toEqual([
      { field: 'address', oldValue: null, newValue: 'Carrera 5' },
    ]);
    expect(diffStudent(base, { ...base, phone: null }, fields)).toEqual([
      { field: 'phone', oldValue: '3001112233', newValue: null },
    ]);
  });

  it('ignora los campos que no están en la lista', () => {
    expect(diffStudent(base, { ...base, ignored: 'b' }, fields)).toEqual([]);
  });

  it('compara booleanos y números, y respeta el orden de fields', () => {
    const after = { ...base, readyToGraduate: true, phone: '1', localityId: 4 };
    expect(diffStudent(base, after, fields).map((c) => c.field)).toEqual([
      'phone',
      'readyToGraduate',
      'localityId',
    ]);
    expect(diffStudent(base, after, ['readyToGraduate'])).toEqual([
      { field: 'readyToGraduate', oldValue: 'false', newValue: 'true' },
    ]);
  });
});
