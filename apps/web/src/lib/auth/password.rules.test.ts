import { describe, expect, it } from 'vitest';
import { passwordStrength } from './password.rules';

describe('passwordStrength', () => {
  it('devuelve empty si no hay nada escrito', () => {
    expect(passwordStrength('')).toBe('empty');
  });

  it('es débil por debajo de 10 caracteres aunque mezcle de todo', () => {
    expect(passwordStrength('Ab1$xyz')).toBe('weak');
  });

  it('es débil con 10 caracteres de un solo tipo', () => {
    expect(passwordStrength('abcdefghij')).toBe('weak');
  });

  it('es aceptable con dos tipos de carácter', () => {
    expect(passwordStrength('abcdefgh12')).toBe('fair');
  });

  it('es buena con tres tipos de carácter', () => {
    expect(passwordStrength('Abcdefgh12')).toBe('good');
  });

  it('es fuerte con los cuatro tipos', () => {
    expect(passwordStrength('Abcdefg12!')).toBe('strong');
  });

  it('premia una frase larga', () => {
    expect(passwordStrength('mi colegio queda en el prado')).toBe('good');
  });

  it('cuenta las letras con tilde y la ñ como letras', () => {
    expect(passwordStrength('ÑANDÚ12345')).toBe('fair');
  });
});
