import { describe, expect, it } from 'vitest';
import { maskEmail } from './mail.rules';

describe('maskEmail', () => {
  it('deja la primera letra del usuario y del dominio', () => {
    expect(maskEmail('rectora@colegio.edu.co')).toBe('r******@c******.edu.co');
  });

  it('enmascara aunque el usuario tenga una sola letra', () => {
    expect(maskEmail('a@b.co')).toBe('a*@b*.co');
  });

  it('no deja pasar textos que no parecen correo', () => {
    expect(maskEmail('sin-arroba')).toBe('***');
    expect(maskEmail('@dominio.co')).toBe('***');
    expect(maskEmail('usuario@')).toBe('***');
  });
});
