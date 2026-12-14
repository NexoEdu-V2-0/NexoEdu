import { describe, expect, it } from 'vitest';
import { isMinorOn } from './activation.rules';

describe('isMinorOn', () => {
  it('considera menor a quien cumple 18 al día siguiente', () => {
    expect(isMinorOn('2008-12-21', '2026-12-20')).toBe(true);
  });

  it('considera mayor a quien cumple 18 ese día', () => {
    expect(isMinorOn('2008-12-21', '2026-12-21')).toBe(false);
  });

  it('considera mayor a quien ya cumplió 18', () => {
    expect(isMinorOn('2000-12-21', '2026-12-20')).toBe(false);
  });
});
