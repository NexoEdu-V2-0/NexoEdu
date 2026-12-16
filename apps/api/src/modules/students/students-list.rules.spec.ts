import { getFreshnessLight, type FreshnessLight } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import { freshnessToUpdatedAtRange, statusesToList } from './students-list.rules';

const DAY = 24 * 60 * 60 * 1000;

/** Aplica el rango igual que lo haría la consulta en la base. */
function inRange(light: FreshnessLight, updatedAt: Date | null, now: Date): boolean {
  const range = freshnessToUpdatedAtRange(light, now);
  if (updatedAt === null) return range.includeNull;
  if (range.gte && updatedAt < range.gte) return false;
  if (range.lt && updatedAt >= range.lt) return false;
  return true;
}

describe('freshnessToUpdatedAtRange', () => {
  // 15 dic 2026, 10:00 a. m. en Bogotá.
  const now = new Date('2026-12-15T15:00:00Z');

  it('corta en la medianoche de Bogotá de hace 90 y 180 días', () => {
    expect(freshnessToUpdatedAtRange('GREEN', now)).toEqual({
      gte: new Date('2026-09-16T05:00:00Z'),
      includeNull: false,
    });
    expect(freshnessToUpdatedAtRange('YELLOW', now)).toEqual({
      gte: new Date('2026-06-18T05:00:00Z'),
      lt: new Date('2026-09-16T05:00:00Z'),
      includeNull: false,
    });
    expect(freshnessToUpdatedAtRange('RED', now)).toEqual({
      lt: new Date('2026-06-18T05:00:00Z'),
      includeNull: true,
    });
  });

  it('solo el rojo incluye a quien nunca actualizó', () => {
    expect(inRange('RED', null, now)).toBe(true);
    expect(inRange('GREEN', null, now)).toBe(false);
    expect(inRange('YELLOW', null, now)).toBe(false);
  });

  it('una fecha futura cuenta como verde', () => {
    expect(inRange('GREEN', new Date(now.getTime() + 3 * DAY), now)).toBe(true);
  });

  // Ojo: si el rango y el semáforo del ítem no coinciden, el admin filtraría por
  // verde y vería filas amarillas. Por eso probamos los bordes contra la función compartida.
  const borders = [89, 90, 91, 179, 180, 181].flatMap((days) => [
    // 00:30 y 23:30 en Bogotá de ese día: el segundo ya es "mañana" en UTC.
    new Date(Date.UTC(2026, 11, 15 - days, 5, 30)),
    new Date(Date.UTC(2026, 11, 15 - days + 1, 4, 30)),
  ]);

  it.each(borders)('coincide con getFreshnessLight para %s', (updatedAt) => {
    for (const now11pm of [now, new Date('2026-12-16T04:30:00Z')]) {
      const expected = getFreshnessLight(updatedAt, now11pm);
      for (const light of ['GREEN', 'YELLOW', 'RED'] as const) {
        expect(inRange(light, updatedAt, now11pm)).toBe(light === expected);
      }
    }
  });
});

describe('statusesToList', () => {
  it('sin filtro trae activos y egresados, no inactivos', () => {
    expect(statusesToList()).toEqual(['ACTIVE', 'ALUMNI']);
  });

  it('con filtro trae solo ese estado', () => {
    expect(statusesToList('INACTIVE')).toEqual(['INACTIVE']);
  });
});
