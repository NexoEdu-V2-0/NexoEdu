import { describe, expect, it } from 'vitest';
import {
  formatPersonName,
  formatSchoolName,
  PERSON_NAME_PATTERN,
  SCHOOL_NAME_PATTERN,
} from './format-name';

describe('formatPersonName', () => {
  it.each([
    ['JUAN PÉREZ', 'Juan Pérez'],
    ['juan pérez', 'Juan Pérez'],
    ['  juan   PÉREZ ', 'Juan Pérez'],
    ['MARÍA DE LOS ÁNGELES', 'María de los Ángeles'],
    ['DE LA CRUZ', 'De la Cruz'],
    ["ANA-MARÍA O'CONNOR", "Ana-María O'Connor"],
    ['McDonald', 'McDonald'],
    ['MUÑOZ', 'Muñoz'],
  ])('guarda "%s" como "%s"', (typed, saved) => {
    expect(formatPersonName(typed)).toBe(saved);
  });

  it('junta una tilde que llega separada de su letra', () => {
    expect(formatPersonName('Pe\u0301rez')).toBe('Pérez');
  });
});

describe('formatSchoolName', () => {
  it.each([
    ['IED SAN JOSÉ', 'IED San José'],
    ['ied san josé', 'IED San José'],
    ['Ied San José', 'IED San José'],
    ['i.e.d. simón bolívar', 'I.E.D. Simón Bolívar'],
    ['INEM MIGUEL ANTONIO CARO', 'INEM Miguel Antonio Caro'],
    ['COLEGIO JUAN XXIII', 'Colegio Juan XXIII'],
    ['IE DISTRITAL NO. 2', 'IE Distrital No. 2'],
  ])('guarda "%s" como "%s"', (typed, saved) => {
    expect(formatSchoolName(typed)).toBe(saved);
  });
});

describe('caracteres permitidos', () => {
  it('rechaza números y símbolos en nombres de personas', () => {
    for (const name of ['Juan2', 'Ana@', 'Pedro.', '---', '']) {
      expect(PERSON_NAME_PATTERN.test(name)).toBe(false);
    }
    expect(PERSON_NAME_PATTERN.test("Ñañez D'Arc-Ríos")).toBe(true);
  });

  it('permite números y puntos en colegios, pero no otros símbolos', () => {
    expect(SCHOOL_NAME_PATTERN.test('I.E.D. No. 2 - Sede B')).toBe(true);
    expect(SCHOOL_NAME_PATTERN.test('Colegio #2')).toBe(false);
    expect(SCHOOL_NAME_PATTERN.test('123')).toBe(false);
  });
});
