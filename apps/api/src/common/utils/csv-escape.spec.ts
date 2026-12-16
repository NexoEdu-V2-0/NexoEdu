import { describe, expect, it } from 'vitest';
import { csvEscape } from './csv-escape';

describe('csvEscape', () => {
  it('deja igual un texto normal', () => {
    expect(csvEscape('hola mundo')).toBe('hola mundo');
    expect(csvEscape('')).toBe('');
  });

  it.each(['=1+1', '+57', '-5', '@SUM(A1)', '\tcelda', '\rcelda'])(
    'antepone comilla simple y entrecomilla si empieza como fórmula (%j)',
    (value) => {
      expect(csvEscape(value)).toBe(`"'${value}"`);
    },
  );

  it('entrecomilla si tiene coma', () => {
    expect(csvEscape('a,b')).toBe('"a,b"');
  });

  it('duplica las comillas internas', () => {
    expect(csvEscape('dijo "hola"')).toBe('"dijo ""hola"""');
  });

  it('entrecomilla si tiene salto de línea', () => {
    expect(csvEscape('a\nb')).toBe('"a\nb"');
  });

  it('duplica comillas también cuando antepone la comilla simple', () => {
    expect(csvEscape('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
  });

  it('no toca un signo en medio del texto', () => {
    expect(csvEscape('a=b')).toBe('a=b');
  });
});
