import { describe, expect, it } from 'vitest';
import {
  canWithdraw,
  EMPTY_EXIT_REQUEST_FORM,
  parseExitRequestParams,
  toCreateExitRequest,
} from './exit-requests.rules';
import { exitRequestSchema } from './exit-requests.schema';

const guardian = {
  fullName: ' Ana Prueba ',
  documentTypeCode: 'CC',
  documentNumber: ' 123 ',
  relationship: ' Madre ',
};

describe('toCreateExitRequest', () => {
  it('solo manda el acudiente si es menor, y quita los espacios de los bordes', () => {
    const values = { kind: 'TRANSFER' as const, reason: ' Nos mudamos ', guardian };
    expect(toCreateExitRequest(values, false)).toEqual({ kind: 'TRANSFER', reason: 'Nos mudamos' });
    expect(toCreateExitRequest(values, true).guardian).toEqual({
      fullName: 'Ana Prueba',
      documentTypeCode: 'CC',
      documentNumber: '123',
      relationship: 'Madre',
    });
  });
});

describe('exitRequestSchema', () => {
  it('pide los datos del acudiente solo a un menor', () => {
    const values = { ...EMPTY_EXIT_REQUEST_FORM, reason: 'Nos mudamos' };
    expect(exitRequestSchema(false).safeParse(values).success).toBe(true);
    expect(exitRequestSchema(true).safeParse(values).success).toBe(false);
  });

  it('el motivo es obligatorio y tiene máximo 500 caracteres', () => {
    const check = (reason: string) =>
      exitRequestSchema(false).safeParse({ ...EMPTY_EXIT_REQUEST_FORM, reason }).success;
    expect(check('   ')).toBe(false);
    expect(check('a'.repeat(500))).toBe(true);
    expect(check('a'.repeat(501))).toBe(false);
  });
});

describe('parseExitRequestParams', () => {
  it('ignora un estado o una página que no existen', () => {
    const parsed = parseExitRequestParams(new URLSearchParams('status=OTRO&page=-2'));
    expect(parsed).toMatchObject({ page: 1, status: undefined });
    expect(parseExitRequestParams(new URLSearchParams('status=PENDING')).status).toBe('PENDING');
  });
});

describe('canWithdraw', () => {
  it('ni un egresado ni uno ya retirado', () => {
    expect(canWithdraw({ status: 'ACTIVE', withdrawnAt: null })).toBe(true);
    expect(canWithdraw({ status: 'INACTIVE', withdrawnAt: null })).toBe(true);
    expect(canWithdraw({ status: 'ALUMNI', withdrawnAt: null })).toBe(false);
    expect(canWithdraw({ status: 'INACTIVE', withdrawnAt: '2026-12-27T15:00:00Z' })).toBe(false);
  });
});
