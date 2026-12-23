import type { NotificationItem, PageResult } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import { flattenPages, nextPage, notificationDate } from './notifications.rules';

// 22 dic 2026, 10:00 a. m. en Bogotá.
const NOW = Date.parse('2026-12-22T15:00:00.000Z');
// Intl separa "p. m." con espacios especiales; aquí solo importa el texto.
const label = (iso: string, short?: boolean) =>
  notificationDate(iso, NOW, short).replace(/\s/g, ' ');

const item = (id: string): NotificationItem => ({
  id,
  type: 'CAMPAIGN_NEW',
  title: id,
  body: 'Texto',
  link: null,
  readAt: null,
  createdAt: '2026-12-22T14:00:00.000Z',
});
const page = (ids: string[], number: number, total: number): PageResult<NotificationItem> => ({
  items: ids.map(item),
  page: number,
  pageSize: 10,
  total,
});

describe('notificationDate', () => {
  it.each([
    ['2026-12-22T14:59:30.000Z', 'Ahora', 'Ahora'],
    ['2026-12-22T15:02:00.000Z', 'Ahora', 'Ahora'],
    ['2026-12-22T14:48:00.000Z', 'Hace 12 min', '12 min'],
    ['2026-12-22T12:00:00.000Z', 'Hace 3 h', '3 h'],
    ['2026-12-21T21:15:00.000Z', 'Ayer, 4:15 p. m.', 'Ayer'],
    ['2026-12-14T15:00:00.000Z', '14 dic', '14 dic'],
    ['2025-12-14T15:00:00.000Z', '14 dic 2025', '14 dic 2025'],
  ])('%s se lee "%s" y en el celular "%s"', (iso, long, short) => {
    expect(label(iso)).toBe(long);
    expect(label(iso, true)).toBe(short);
  });

  it('usa el día de Bogotá y no el de UTC', () => {
    // En UTC ya es 22, pero en Bogotá son las 11 de la noche del 21.
    expect(label('2026-12-22T04:00:00.000Z')).toBe('Ayer, 11:00 p. m.');
  });
});

describe('páginas', () => {
  it('pide la siguiente solo si faltan', () => {
    expect(nextPage(page([], 1, 11))).toBe(2);
    expect(nextPage(page([], 1, 10))).toBeUndefined();
    expect(nextPage(page([], 1, 0))).toBeUndefined();
  });

  it('quita la que se repite cuando llegó una nueva entre páginas', () => {
    const ids = flattenPages([page(['a', 'b'], 1, 3), page(['b', 'c'], 2, 3)]).map(({ id }) => id);
    expect(ids).toEqual(['a', 'b', 'c']);
  });
});
