import { describe, expect, it } from 'vitest';
import {
  canUseContextualAccess,
  isSessionActive,
  isValidReason,
  normalizeReason,
  sessionExpiresAt,
} from './contextual-access.rules';

const now = new Date('2027-01-04T15:00:00Z');
const later = new Date(now.getTime() + 1);

describe('motivo del acceso', () => {
  it('recorta los extremos y deja igual lo que no es texto', () => {
    expect(normalizeReason('  revisar una carga  ')).toBe('revisar una carga');
    expect(normalizeReason(42)).toBe(42);
  });

  it.each([
    [9, false],
    [10, true],
    [300, true],
    [301, false],
  ])('con %i caracteres es válido: %s', (length, expected) => {
    expect(isValidReason('a'.repeat(length))).toBe(expected);
  });
});

describe('vigencia de la sesión', () => {
  it('vence 30 minutos después de abrirla', () => {
    expect(sessionExpiresAt(now).toISOString()).toBe('2027-01-04T15:30:00.000Z');
  });

  it('solo sirve si no está cerrada y no ha vencido', () => {
    expect(isSessionActive({ expiresAt: later, closedAt: null }, now)).toBe(true);
    expect(isSessionActive({ expiresAt: now, closedAt: null }, now)).toBe(false);
    expect(isSessionActive({ expiresAt: later, closedAt: now }, now)).toBe(false);
  });
});

describe('solo lectura', () => {
  it.each(['GET', 'HEAD'])('permite %s', (method) => {
    expect(canUseContextualAccess(method)).toBe(true);
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])('rechaza %s', (method) => {
    expect(canUseContextualAccess(method)).toBe(false);
  });
});
