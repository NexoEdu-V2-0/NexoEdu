import { describe, expect, it } from 'vitest';
import { formatCountdown, secondsLeft, supportReasonSchema } from './support.rules';

describe('modo soporte · reglas', () => {
  it('cuenta los segundos que quedan y nunca baja de cero', () => {
    const expiresAt = '2027-01-05T15:30:00.000Z';
    expect(secondsLeft(expiresAt, new Date('2027-01-05T15:05:47.000Z'))).toBe(1453);
    expect(secondsLeft(expiresAt, new Date('2027-01-05T16:00:00.000Z'))).toBe(0);
    expect(formatCountdown(1453)).toBe('24:13');
    expect(formatCountdown(5)).toBe('0:05');
  });

  it('mide el motivo sin los espacios de los extremos', () => {
    const valid = (reason: string) => supportReasonSchema.safeParse({ reason }).success;
    expect(valid('   corto    ')).toBe(false);
    expect(valid('1234567890')).toBe(true);
    expect(valid('a'.repeat(301))).toBe(false);
  });
});
