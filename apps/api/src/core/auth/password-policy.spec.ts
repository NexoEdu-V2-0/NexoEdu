import { describe, expect, it } from 'vitest';
import { assertPasswordPolicy } from './password-policy';

describe('Política de contraseñas', () => {
  it('rechaza menos de diez caracteres y contraseñas de la lista', () => {
    expect(() => assertPasswordPolicy('abcdefghi', 'newPassword')).toThrow();
    expect(() => assertPasswordPolicy('1234567890', 'password')).toThrow();
  });

  it('acepta una frase fuera de la lista', () => {
    expect(() => assertPasswordPolicy('Cielo violeta sobre el río', 'newPassword')).not.toThrow();
  });
});
