import { describe, expect, it } from 'vitest';
import {
  findGuardianProblem,
  findWithdrawalProblem,
  requiresGuardian,
  toMembershipEndReason,
} from './exit-requests.rules';

const guardian = {
  fullName: 'Acudiente Ficticio',
  documentTypeCode: 'CC',
  documentNumber: '1001',
  relationship: 'Madre',
};

describe('requiresGuardian', () => {
  // 03:00 UTC del 28 todavía es 27 de diciembre en Bogotá.
  const now = new Date('2026-12-28T03:00:00Z');

  it.each([
    { birthDate: '2008-12-27', expected: false },
    { birthDate: '2008-12-28', expected: true },
  ])('con nacimiento $birthDate responde $expected en la fecha de Bogotá', (item) => {
    expect(requiresGuardian(new Date(item.birthDate), now)).toBe(item.expected);
  });
});

describe('findWithdrawalProblem', () => {
  it.each(['ACTIVE', 'INACTIVE'] as const)('un estudiante %s se puede retirar', (status) => {
    expect(findWithdrawalProblem({ status, withdrawnAt: null })).toBeNull();
  });

  it('un egresado no se retira', () => {
    expect(findWithdrawalProblem({ status: 'ALUMNI', withdrawnAt: null })).toContain('egresado');
  });

  it('no se retira dos veces', () => {
    expect(findWithdrawalProblem({ status: 'INACTIVE', withdrawnAt: new Date() })).toContain('ya');
  });
});

describe('findGuardianProblem', () => {
  it('el menor necesita acudiente y el mayor no', () => {
    expect(findGuardianProblem(true, {})).not.toBeNull();
    expect(findGuardianProblem(true, { guardian })).toBeNull();
    expect(findGuardianProblem(false, { guardian })).not.toBeNull();
    expect(findGuardianProblem(false, {})).toBeNull();
  });
});

describe('toMembershipEndReason', () => {
  it('distingue el traslado del retiro', () => {
    expect(toMembershipEndReason('TRANSFER')).toBe('TRANSFER');
    expect(toMembershipEndReason('WITHDRAWAL')).toBe('WITHDRAWN');
  });
});
