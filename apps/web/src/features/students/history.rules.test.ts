import type { CatalogsResponse } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import { historyAuthor, historyDate, historyFieldLabel, historyValue } from './history.rules';

const catalogs: CatalogsResponse = {
  documentTypes: [],
  genders: [{ code: 'F', name: 'Femenino' }],
  grades: [{ code: '11', name: '11°' }],
  localities: [{ id: 1, code: 'R', name: 'Riomar' }],
  neighborhoods: [{ id: 2, localityId: 1, code: 'P', name: 'El Prado' }],
};

describe('historyFieldLabel', () => {
  it('traduce los campos y deja tal cual el que no conoce', () => {
    expect(historyFieldLabel('phone')).toBe('Teléfono');
    expect(historyFieldLabel('newField')).toBe('newField');
  });
});

describe('historyValue', () => {
  it.each([
    ['genderCode', 'F', 'Femenino'],
    ['gradeCode', '11', '11°'],
    ['localityId', '1', 'Riomar'],
    ['neighborhoodId', '2', 'El Prado'],
    ['neighborhoodId', '99', '99'],
    ['status', 'ALUMNI', 'Egresado'],
    ['occupationStatus', 'BOTH', 'Estudia y trabaja'],
    ['readyToGraduate', 'true', 'Sí'],
    ['readyToGraduate', 'false', 'No'],
    ['birthDate', '2009-03-14', '14/03/2009'],
    ['phone', '300 555 0142', '300 555 0142'],
  ])('%s %s se lee como %s', (field, value, expected) => {
    expect(historyValue(field, value, catalogs)).toBe(expected);
  });

  it('sin dato devuelve null', () => {
    expect(historyValue('gradeCode', null, catalogs)).toBeNull();
  });
});

describe('historyAuthor', () => {
  it('distingue estudiante, administrador y sistema', () => {
    const email = 'a@ejemplo.edu.co';
    expect(historyAuthor({ id: '1', displayName: 'Daniela Ariza', email })).toEqual({
      name: 'Daniela Ariza',
      role: 'Estudiante',
    });
    expect(historyAuthor({ id: '2', displayName: null, email })).toEqual({
      name: email,
      role: null,
    });
    expect(historyAuthor(null)).toEqual({ name: 'Sistema', role: null });
  });
});

describe('historyDate', () => {
  it('usa la fecha y la hora de Bogotá', () => {
    const { date, time } = historyDate('2026-12-23T01:15:00.000Z');
    expect(date).toBe('22/12/2026');
    expect(time).toMatch(/^8:15\sp\.\sm\.$/);
  });
});
