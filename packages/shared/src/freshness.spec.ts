import { describe, expect, it } from 'vitest';
import { getFreshnessLight } from './freshness';

// Mediodía en Bogotá de un día fijo; las demás fechas se calculan sumando días.
const today = new Date('2027-03-12T12:00:00-05:00');

/** Devuelve la fecha de `today` menos `days` días (mismo mediodía de Bogotá). */
function daysAgo(days: number): Date {
  return new Date(today.getTime() - days * 24 * 60 * 60 * 1000);
}

describe('getFreshnessLight', () => {
  it('es verde si se actualizó hoy (0 días)', () => {
    expect(getFreshnessLight(daysAgo(0), today)).toBe('GREEN');
  });

  it('es verde con exactamente 90 días', () => {
    expect(getFreshnessLight(daysAgo(90), today)).toBe('GREEN');
  });

  it('es amarillo con 91 días', () => {
    expect(getFreshnessLight(daysAgo(91), today)).toBe('YELLOW');
  });

  it('es amarillo con exactamente 180 días', () => {
    expect(getFreshnessLight(daysAgo(180), today)).toBe('YELLOW');
  });

  it('es rojo con 181 días', () => {
    expect(getFreshnessLight(daysAgo(181), today)).toBe('RED');
  });

  it('es rojo si nunca se actualizó', () => {
    expect(getFreshnessLight(null, today)).toBe('RED');
  });

  it('es verde si la última actualización está en el futuro', () => {
    expect(getFreshnessLight(daysAgo(-5), today)).toBe('GREEN');
  });

  it('cuenta las fechas de Bogotá aunque el instante ya sea otro día en UTC', () => {
    // 04:30 UTC del 13 dic sigue siendo 12 dic (23:30) en Bogotá.
    const lastUpdate = new Date('2026-12-13T04:30:00Z');
    const now = new Date('2027-03-12T23:00:00-05:00');

    // Bogotá: 12 dic -> 12 mar = 90 días, todavía verde.
    expect(getFreshnessLight(lastUpdate, now)).toBe('GREEN');
  });

  it('no se deja engañar por el cambio de día en UTC (90 en Bogotá, 91 en UTC)', () => {
    const lastUpdate = new Date('2026-12-12T12:00:00-05:00');
    // 23:00 en Bogotá del 12 mar ya es 13 mar en UTC.
    const now = new Date('2027-03-12T23:00:00-05:00');

    // Contando días UTC serían 91 y saldría amarillo; en Bogotá son 90.
    const msPerDay = 24 * 60 * 60 * 1000;
    const utcDays = Math.round(
      (Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) -
        Date.UTC(lastUpdate.getUTCFullYear(), lastUpdate.getUTCMonth(), lastUpdate.getUTCDate())) /
        msPerDay,
    );
    expect(utcDays).toBe(91);
    expect(getFreshnessLight(lastUpdate, now)).toBe('GREEN');
  });
});
