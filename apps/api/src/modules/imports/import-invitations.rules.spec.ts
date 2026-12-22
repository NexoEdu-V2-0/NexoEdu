import { describe, expect, it } from 'vitest';
import { isRetryable, LOST_PENDING_AFTER_MS } from './import-invitations.rules';

const now = new Date('2026-12-22T10:00:00Z');
const aged = (status: 'PENDING' | 'FAILED' | 'SENT', ageMs: number) => ({
  status,
  updatedAt: new Date(now.getTime() - ageMs),
});

const retryable = (
  row: ReturnType<typeof aged>,
  { hasLiveJob = false, activityAgeMs = 60 * 60_000 } = {},
) =>
  isRetryable(row, {
    hasLiveJob,
    batchLastActivity: new Date(now.getTime() - activityAgeMs),
    now,
  });

describe('isRetryable', () => {
  it('siempre reintenta una FAILED, aunque el lote tenga actividad reciente', () => {
    expect(retryable(aged('FAILED', 0), { activityAgeMs: 0 })).toBe(true);
  });

  it('no toca una PENDING con trabajo vivo, por vieja que sea', () => {
    expect(retryable(aged('PENDING', 60 * 60_000), { hasLiveJob: true })).toBe(false);
  });

  it('no toca una PENDING reciente sin trabajo', () => {
    expect(retryable(aged('PENDING', 1_000))).toBe(false);
  });

  it('no toca una PENDING vieja mientras el lote siga activo', () => {
    expect(retryable(aged('PENDING', 60 * 60_000), { activityAgeMs: 1_000 })).toBe(false);
  });

  it('reintenta una PENDING vieja, sin trabajo y con el lote quieto', () => {
    const age = LOST_PENDING_AFTER_MS + 1;
    expect(retryable(aged('PENDING', age), { activityAgeMs: age })).toBe(true);
  });

  it('con 5 minutos exactos todavía espera', () => {
    expect(retryable(aged('PENDING', LOST_PENDING_AFTER_MS))).toBe(false);
  });

  it('no reintenta las que ya salieron', () => {
    expect(retryable(aged('SENT', 60 * 60_000))).toBe(false);
  });
});
