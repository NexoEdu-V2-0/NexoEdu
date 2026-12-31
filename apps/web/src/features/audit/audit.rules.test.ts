import { AuditAction, type AuditLogItem } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import {
  auditActionLabel,
  auditActionOptions,
  auditActor,
  auditDate,
  isAuditDay,
  isRangeInverted,
  parseAuditParams,
} from './audit.rules';

const TENANT = '11111111-2222-4333-8444-555555555555';

function item(changes: Partial<AuditLogItem>): AuditLogItem {
  return {
    id: 'a1',
    createdAt: '2026-12-22T03:05:09.000Z',
    action: AuditAction.TENANT_UPDATED,
    actorUserId: null,
    actorEmail: null,
    actorRole: null,
    tenantId: null,
    tenantName: null,
    entityType: null,
    entityId: null,
    accessMode: 'NORMAL',
    ip: '10.0.0.1',
    correlationId: null,
    metadata: null,
    ...changes,
  };
}

describe('acciones', () => {
  it('traduce las acciones', () => {
    expect(auditActionLabel(AuditAction.AUTH_LOGIN_FAILED)).toBe('Inicio de sesión fallido');
  });

  it('muestra el código de una acción que la web no conoce', () => {
    expect(auditActionLabel('SOMETHING_NEW')).toBe('SOMETHING_NEW');
  });

  it('el filtro ofrece todas las acciones una sola vez', () => {
    const offered = auditActionOptions().flatMap((group) => group.actions);
    expect([...offered].sort()).toEqual(Object.values(AuditAction).sort());
  });
});

describe('auditActor', () => {
  it('muestra el correo y el rol en español', () => {
    const row = item({
      actorUserId: 'u1',
      actorEmail: 'ana@demo.test',
      actorRole: 'INSTITUTION_ADMIN',
    });
    expect(auditActor(row)).toEqual({
      name: 'ana@demo.test',
      role: 'Administrador de institución',
    });
  });

  it('explica las acciones sin cuenta', () => {
    expect(auditActor(item({ action: AuditAction.AUTH_LOGIN_FAILED })).name).toBe(
      'Correo no registrado',
    );
    expect(auditActor(item({})).name).toBe('Sin sesión');
    expect(auditActor(item({ ip: null })).name).toBe('Sistema');
  });
});

describe('auditDate', () => {
  it('usa la fecha de Bogotá aunque en UTC ya sea otro día', () => {
    const { date, time } = auditDate('2026-12-22T03:05:09.000Z');
    expect(date).toBe('21/12/2026');
    expect(time).toMatch(/^10:05:09/);
  });
});

describe('filtros', () => {
  it('acepta solo días reales y completos', () => {
    expect(isAuditDay('2026-12-31')).toBe(true);
    expect(isAuditDay('2026-02-31')).toBe(false);
    expect(isAuditDay('0002-12-31')).toBe(false);
    expect(isAuditDay('ayer')).toBe(false);
  });

  it('lee los filtros válidos de la URL', () => {
    const search = new URLSearchParams(
      `page=2&pageSize=50&tenantId=${TENANT}&action=AUTH_LOGIN&from=2026-12-01&to=2026-12-31`,
    );
    expect(parseAuditParams(search)).toEqual({
      page: 2,
      pageSize: 50,
      tenantId: TENANT,
      action: 'AUTH_LOGIN',
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  it('ignora lo que la API rechazaría', () => {
    const search = new URLSearchParams('page=-1&pageSize=7&tenantId=x&action=NOPE&from=2026-13-01');
    expect(parseAuditParams(search)).toEqual({ page: 1, pageSize: 20 });
  });

  it('detecta las fechas al revés; el mismo día sí vale', () => {
    expect(isRangeInverted({ from: '2026-12-02', to: '2026-12-01' })).toBe(true);
    expect(isRangeInverted({ from: '2026-12-01', to: '2026-12-01' })).toBe(false);
    expect(isRangeInverted({ from: '2026-12-01' })).toBe(false);
  });
});
