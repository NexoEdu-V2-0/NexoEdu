import { describe, expect, it } from 'vitest';
import {
  bogotaDateKey,
  dailyCounterKey,
  maskEmail,
  nextDailyWindow,
  parseMailFrom,
} from './mail.rules';

describe('maskEmail', () => {
  it('deja la primera letra del usuario y del dominio', () => {
    expect(maskEmail('rectora@colegio.edu.co')).toBe('r******@c******.edu.co');
  });

  it('enmascara aunque el usuario tenga una sola letra', () => {
    expect(maskEmail('a@b.co')).toBe('a*@b*.co');
  });

  it('no deja pasar textos que no parecen correo', () => {
    expect(maskEmail('sin-arroba')).toBe('***');
    expect(maskEmail('@dominio.co')).toBe('***');
    expect(maskEmail('usuario@')).toBe('***');
  });
});

describe('bogotaDateKey', () => {
  it('usa el día de Bogotá, no el de UTC', () => {
    // 02:00 UTC del 2 de enero todavía es 1 de enero a las 21:00 en Bogotá.
    expect(bogotaDateKey(new Date('2027-01-02T02:00:00Z'))).toBe('2027-01-01');
    expect(bogotaDateKey(new Date('2027-01-02T05:00:00Z'))).toBe('2027-01-02');
  });
});

describe('dailyCounterKey', () => {
  it('arma la clave del contador con el día de Bogotá', () => {
    expect(dailyCounterKey(new Date('2027-01-02T02:00:00Z'))).toBe('mail:sent:2027-01-01');
  });
});

describe('nextDailyWindow', () => {
  it('devuelve el día siguiente a las 00:05 de Bogotá', () => {
    expect(nextDailyWindow(new Date('2027-01-01T15:00:00Z')).toISOString()).toBe(
      '2027-01-02T05:05:00.000Z',
    );
  });

  it('respeta el día de Bogotá cuando en UTC ya cambió', () => {
    expect(nextDailyWindow(new Date('2027-01-02T02:00:00Z')).toISOString()).toBe(
      '2027-01-02T05:05:00.000Z',
    );
  });

  it('cruza fin de mes y de año', () => {
    expect(nextDailyWindow(new Date('2026-12-31T20:00:00Z')).toISOString()).toBe(
      '2027-01-01T05:05:00.000Z',
    );
  });
});

describe('parseMailFrom', () => {
  it('lee nombre y correo', () => {
    expect(parseMailFrom('NexoEdu <no-reply@nexoedu.co>')).toEqual({
      name: 'NexoEdu',
      email: 'no-reply@nexoedu.co',
    });
    expect(parseMailFrom('"Alcaldía de Barranquilla" <a@b.co>').name).toBe(
      'Alcaldía de Barranquilla',
    );
  });

  it('acepta solo el correo', () => {
    expect(parseMailFrom('a@b.co')).toEqual({ name: 'NexoEdu', email: 'a@b.co' });
  });

  it('rechaza lo que no es un correo', () => {
    expect(() => parseMailFrom('NexoEdu')).toThrow(/MAIL_FROM/);
    expect(() => parseMailFrom('NexoEdu <sin-arroba>')).toThrow(/MAIL_FROM/);
  });
});
