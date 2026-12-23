import { describe, expect, it } from 'vitest';
import { cleanCode } from './code-input.rules';

describe('cleanCode', () => {
  it('acepta el código pegado con espacios', () => {
    expect(cleanCode('123 456')).toBe('123456');
    expect(cleanCode(' 12-34 ')).toBe('1234');
  });

  it('quita letras y corta a seis dígitos', () => {
    expect(cleanCode('a1b2c3')).toBe('123');
    expect(cleanCode('12345678')).toBe('123456');
  });
});
