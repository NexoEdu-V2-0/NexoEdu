import { describe, expect, it } from 'vitest';
import { isMfaLockedOut, isStepReused, MFA_CODE_PATTERN, mfaState } from './mfa.rules';

describe('reglas de MFA', () => {
  it('distingue sin configurar, pendiente y activo', () => {
    expect(mfaState({ mfaSecret: null, mfaEnabledAt: null })).toBe('DISABLED');
    expect(mfaState({ mfaSecret: 'x', mfaEnabledAt: null })).toBe('PENDING');
    expect(mfaState({ mfaSecret: 'x', mfaEnabledAt: new Date() })).toBe('ENABLED');
  });

  it('rechaza el intervalo ya usado y los anteriores', () => {
    expect(isStepReused(10, null)).toBe(false);
    expect(isStepReused(11, 10)).toBe(false);
    expect(isStepReused(10, 10)).toBe(true);
    expect(isStepReused(9, 10)).toBe(true);
  });

  it('bloquea la cuenta desde el quinto código errado', () => {
    expect(isMfaLockedOut(0)).toBe(false);
    expect(isMfaLockedOut(4)).toBe(false);
    expect(isMfaLockedOut(5)).toBe(true);
    expect(isMfaLockedOut(6)).toBe(true);
  });

  it('solo acepta 6 dígitos', () => {
    expect(MFA_CODE_PATTERN.test('012345')).toBe(true);
    for (const code of ['12345', '1234567', '12345a', ' 123456', '']) {
      expect(MFA_CODE_PATTERN.test(code)).toBe(false);
    }
  });
});
