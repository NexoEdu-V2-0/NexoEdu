import { describe, expect, it } from 'vitest';
import {
  applyPersonalUpdate,
  findPersonalUpdateErrors,
  isEmptyPersonalUpdate,
  type PersonalData,
} from './student-personal.rules';

const current: PersonalData = {
  documentTypeCode: 'TI',
  documentNumber: 'PRUEBA123',
  firstNames: 'Ana',
  lastNames: 'Perez',
  birthDate: new Date('2010-05-10'),
  genderCode: 'F',
  email: 'ana@example.test',
  phone: '3000000000',
  address: 'Calle 1',
  localityId: 1,
  neighborhoodId: 2,
};
const now = new Date('2026-12-31T15:00:00Z');

describe('applyPersonalUpdate', () => {
  it('cambia solo lo que llega', () => {
    expect(applyPersonalUpdate(current, { lastNames: 'Pérez' })).toEqual({
      ...current,
      lastNames: 'Pérez',
    });
  });

  it('un teléfono vacío o una dirección en null quedan en null', () => {
    expect(applyPersonalUpdate(current, { phone: '', address: null })).toMatchObject({
      phone: null,
      address: null,
    });
  });
});

describe('isEmptyPersonalUpdate', () => {
  it('borrar un dato opcional sí cuenta como cambio', () => {
    expect(isEmptyPersonalUpdate({})).toBe(true);
    expect(isEmptyPersonalUpdate({ phone: null })).toBe(false);
  });
});

describe('findPersonalUpdateErrors', () => {
  it('el correo solo se cambia si la cuenta no está activada', () => {
    expect(findPersonalUpdateErrors(['email'], current, true, now)).toEqual([]);
    expect(findPersonalUpdateErrors(['email'], current, false, now)).toEqual([
      expect.objectContaining({ field: 'email' }),
    ]);
  });

  it('revisa la edad solo cuando cambia la fecha de nacimiento', () => {
    // Un egresado de 30 años: se le puede corregir el nombre.
    const older = { ...current, birthDate: new Date('1996-05-10') };
    expect(findPersonalUpdateErrors(['firstNames'], older, false, now)).toEqual([]);
    expect(findPersonalUpdateErrors(['birthDate'], older, false, now)).toEqual([
      expect.objectContaining({ field: 'birthDate' }),
    ]);
  });
});
