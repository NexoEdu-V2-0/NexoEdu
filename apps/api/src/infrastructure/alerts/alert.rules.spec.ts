import { describe, expect, it } from 'vitest';
import {
  ALERT_COOLDOWN_MINUTES,
  buildAlertDetail,
  hasReachedThreshold,
  isCooldownOver,
  trimToWindow,
} from './alert.rules';

const minute = 60_000;

describe('trimToWindow', () => {
  it('descarta lo viejo y conserva lo reciente', () => {
    const now = 100 * minute;
    expect(trimToWindow([80 * minute, 95 * minute, 100 * minute], now, 10)).toEqual([
      95 * minute,
      100 * minute,
    ]);
  });

  it('el evento justo en el límite de la ventana ya queda fuera', () => {
    expect(trimToWindow([90 * minute], 100 * minute, 10)).toEqual([]);
  });

  it('con una lista vacía devuelve una lista vacía', () => {
    expect(trimToWindow([], 100 * minute, 10)).toEqual([]);
  });
});

describe('hasReachedThreshold', () => {
  it('no alerta por debajo del umbral y sí al llegar a él', () => {
    expect(hasReachedThreshold(4, 5)).toBe(false);
    expect(hasReachedThreshold(5, 5)).toBe(true);
    expect(hasReachedThreshold(6, 5)).toBe(true);
  });
});

describe('isCooldownOver', () => {
  it('permite enviar si nunca se envió', () => {
    expect(isCooldownOver(undefined, 1_000)).toBe(true);
  });

  it('bloquea dentro de la pausa y libera justo al cumplirse', () => {
    const last = 1_000_000;
    expect(isCooldownOver(last, last + (ALERT_COOLDOWN_MINUTES * minute - 1))).toBe(false);
    expect(isCooldownOver(last, last + ALERT_COOLDOWN_MINUTES * minute)).toBe(true);
  });
});

describe('buildAlertDetail', () => {
  it('menciona tipo, cantidad, ventana y hora de Bogotá', () => {
    const detail = buildAlertDetail('LOGIN_FAILED', 20, 10, new Date('2027-01-01T15:00:00Z'));
    expect(detail).toContain('20 inicios de sesión fallidos');
    expect(detail).toContain('últimos 10 minutos');
    expect(detail).toMatch(/10[:.]00/);
  });

  it('tiene un texto para cada tipo de evento', () => {
    const now = new Date('2027-01-01T15:00:00Z');
    expect(buildAlertDetail('CROSS_TENANT_DENIED', 5, 10, now)).toContain('entre instituciones');
    expect(buildAlertDetail('SERVER_ERROR', 10, 10, now)).toContain('5xx');
    expect(buildAlertDetail('MAIL_FAILED', 3, 10, now)).toContain('correos');
  });
});
