import { describe, expect, it } from 'vitest';
import { formatBogotaDate } from './dates';

describe('formatBogotaDate', () => {
  it('da la fecha como dd/mm/aaaa', () => {
    expect(formatBogotaDate('2026-12-10T15:00:00.000Z')).toBe('10/12/2026');
  });

  it('usa la fecha de Bogotá y no la de UTC', () => {
    // 2 a. m. UTC del 11 de diciembre todavía es 10 de diciembre en Bogotá.
    expect(formatBogotaDate('2026-12-11T02:00:00.000Z')).toBe('10/12/2026');
  });
});
