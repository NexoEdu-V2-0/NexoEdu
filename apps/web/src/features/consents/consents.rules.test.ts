import { describe, expect, it } from 'vitest';
import {
  EMPTY_CONSENT_FORM,
  formatPolicyDate,
  studentFirstName,
  toConsentRequest,
} from './consents.rules';

const guardian = {
  fullName: '  Marta Lucía Rojas Díaz ',
  documentTypeCode: 'CC',
  documentNumber: '32765432 ',
  relationship: 'Madre',
};

describe('toConsentRequest', () => {
  it('un mayor de edad acepta solo y sin datos de acudiente', () => {
    expect(toConsentRequest({ accepted: true, guardian }, false)).toEqual({ givenBy: 'STUDENT' });
  });

  it('un menor acepta por medio del acudiente, con los datos limpios', () => {
    expect(toConsentRequest({ accepted: true, guardian }, true)).toEqual({
      givenBy: 'GUARDIAN',
      guardian: {
        fullName: 'Marta Lucía Rojas Díaz',
        documentTypeCode: 'CC',
        documentNumber: '32765432',
        relationship: 'Madre',
      },
    });
  });

  it('el formulario vacío no trae datos precargados', () => {
    expect(EMPTY_CONSENT_FORM.guardian.fullName).toBe('');
    expect(EMPTY_CONSENT_FORM.accepted).toBe(false);
  });
});

describe('studentFirstName', () => {
  it('toma el primer nombre', () => {
    expect(studentFirstName('Valentina Rojas')).toBe('Valentina');
  });

  it('usa una frase neutra si no hay nombre', () => {
    expect(studentFirstName(null)).toBe('el estudiante');
    expect(studentFirstName('  ')).toBe('el estudiante');
  });
});

describe('formatPolicyDate', () => {
  it('usa la fecha de Bogotá', () => {
    // 2 a. m. UTC del 11 de diciembre todavía es 10 de diciembre en Bogotá.
    expect(formatPolicyDate('2026-12-11T02:00:00.000Z')).toBe('10/12/2026');
  });
});
