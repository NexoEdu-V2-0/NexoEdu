import { describe, expect, it } from 'vitest';
import { accountInitials } from './account.rules';

describe('accountInitials', () => {
  it('toma la inicial del nombre y del apellido', () => {
    expect(accountInitials('Valentina Rojas')).toBe('VR');
    expect(accountInitials('Ángela Núñez')).toBe('ÁN');
  });

  it('de un correo toma lo que va antes de la arroba', () => {
    expect(accountInitials('demo@ejemplo.edu.co')).toBe('DE');
    expect(accountInitials('ana.perez@ejemplo.edu.co')).toBe('AP');
  });

  it('sin letras devuelve "U"', () => {
    expect(accountInitials('')).toBe('U');
  });
});
