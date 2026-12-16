import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { buildCreatedAtRange, toAuditLogItem, type AuditLogRow } from './audit.rules';

describe('buildCreatedAtRange', () => {
  it('sin fechas no filtra', () => {
    expect(buildCreatedAtRange()).toEqual({});
  });

  it('from empieza a medianoche de Bogotá (05:00 UTC)', () => {
    expect(buildCreatedAtRange('2026-12-10')).toEqual({
      gte: new Date('2026-12-10T05:00:00.000Z'),
    });
  });

  it('to incluye todo ese día: llega hasta el inicio del día siguiente, excluido', () => {
    expect(buildCreatedAtRange(undefined, '2026-12-31')).toEqual({
      lt: new Date('2027-01-01T05:00:00.000Z'),
    });
  });

  it('acepta from igual a to (un solo día)', () => {
    expect(buildCreatedAtRange('2026-12-10', '2026-12-10')).toEqual({
      gte: new Date('2026-12-10T05:00:00.000Z'),
      lt: new Date('2026-12-11T05:00:00.000Z'),
    });
  });

  it('rechaza from posterior a to con VALIDATION_FAILED', () => {
    try {
      buildCreatedAtRange('2026-12-11', '2026-12-10');
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getResponse()).toMatchObject({
        code: 'VALIDATION_FAILED',
      });
    }
  });
});

describe('toAuditLogItem', () => {
  const row: AuditLogRow = {
    id: 'a-1',
    createdAt: new Date('2026-12-10T15:00:00.000Z'),
    action: 'AUTH_LOGIN_FAILED',
    actorUserId: null,
    actorRole: null,
    tenantId: 't-9',
    entityType: null,
    entityId: null,
    accessMode: 'NORMAL',
    ip: null,
    correlationId: null,
    metadata: { reason: 'x' },
  };

  it('deja correo y colegio en null si no hay actor o no se encontró', () => {
    const item = toAuditLogItem(row, new Map(), new Map());
    expect(item).toMatchObject({ actorEmail: null, tenantName: null, metadata: { reason: 'x' } });
    expect(item.createdAt).toBe('2026-12-10T15:00:00.000Z');
  });
});
