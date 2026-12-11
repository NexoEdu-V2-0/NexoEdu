import { describe, expect, it } from 'vitest';
import { loginSchema } from './login.schema';

describe('loginSchema', () => {
  it('acepta correo y contraseña, y normaliza el correo', () => {
    const result = loginSchema.parse({ email: ' Ana@Demo.EDU.co ', password: 'secreta-123' });
    expect(result).toEqual({ email: 'ana@demo.edu.co', password: 'secreta-123' });
  });

  it('rechaza un correo inválido', () => {
    const result = loginSchema.safeParse({ email: 'ana@', password: 'x' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe('Escribe un correo válido.');
  });

  it('pide la contraseña', () => {
    const result = loginSchema.safeParse({ email: 'ana@demo.edu.co', password: '' });
    expect(result.error?.issues[0].message).toBe('Escribe tu contraseña.');
  });
});
