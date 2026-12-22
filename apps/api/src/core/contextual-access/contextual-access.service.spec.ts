import { Role } from '@nexoedu/shared';
import { describe, expect, it, vi } from 'vitest';
import { runWithRequestContext } from '../../common/context/request-context';
import type { AuditService } from '../audit/audit.service';
import type { ContextualAccessRepository } from './contextual-access.repository';
import { ContextualAccessService } from './contextual-access.service';

const user = { id: 'sa-1', role: Role.SUPER_ADMIN, tenantId: null, sessionId: 's-1' };
const context = { correlationId: 'c-1', ip: '127.0.0.1', user };
const school = { id: 't-1', schemaName: 'tenant_0123456789ab', status: 'ACTIVE' };
const reason = 'Revisar una carga reportada';

function setup() {
  const repository = {
    findTenant: vi.fn().mockResolvedValue({ status: 'ACTIVE' }),
    replaceOpenSession: vi.fn(
      async (_session: unknown, _now: Date, record: (tx: unknown) => Promise<void>) => record('tx'),
    ),
    closeOpenSession: vi.fn().mockResolvedValue([{ id: 'x-1', tenantId: 't-1' }]),
    findOpenSession: vi.fn().mockResolvedValue({
      expiresAt: new Date(Date.now() + 60_000),
      closedAt: null,
      tenant: school,
    }),
  };
  const audit = { log: vi.fn().mockResolvedValue(undefined) };
  const service = new ContextualAccessService(
    repository as unknown as ContextualAccessRepository,
    audit as unknown as AuditService,
  );
  const run = <T>(work: () => Promise<T>) => runWithRequestContext(context, work);
  return { service, repository, audit, run };
}

describe('ContextualAccessService.open', () => {
  it('guarda el motivo recortado y audita sin él, dentro de la misma transacción', async () => {
    const { service, repository, audit, run } = setup();
    const result = await run(() => service.open('t-1', `  ${reason}  `));

    expect(repository.replaceOpenSession.mock.calls[0]?.[0]).toMatchObject({
      superAdminId: 'sa-1',
      tenantId: 't-1',
      reason,
    });
    expect(audit.log).toHaveBeenCalledWith(
      {
        action: 'CONTEXTUAL_ACCESS_OPENED',
        entityType: 'tenant',
        entityId: 't-1',
        tenantId: 't-1',
        metadata: { expiresAt: result.expiresAt },
      },
      'tx',
    );
  });

  it.each([
    ['un motivo corto', { status: 'ACTIVE' }, 'corto', 400],
    ['un colegio que no existe', null, reason, 404],
    ['un colegio inactivo', { status: 'INACTIVE' }, reason, 409],
  ])('rechaza %s', async (_case, tenant, text, status) => {
    const { service, repository, audit, run } = setup();
    repository.findTenant.mockResolvedValue(tenant);
    await expect(run(() => service.open('t-1', text))).rejects.toMatchObject({ status });
    expect(repository.replaceOpenSession).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });
});

describe('ContextualAccessService.close', () => {
  it('audita el cierre con el colegio de la sesión cerrada', async () => {
    const { service, audit, run } = setup();
    await run(() => service.close());
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CONTEXTUAL_ACCESS_CLOSED', tenantId: 't-1' }),
    );
  });

  it('no audita si no había sesión', async () => {
    const { service, repository, audit, run } = setup();
    repository.closeOpenSession.mockResolvedValue([]);
    await run(() => service.close());
    expect(audit.log).not.toHaveBeenCalled();
  });
});

describe('ContextualAccessService.findActiveTenant', () => {
  it('devuelve el colegio de una sesión vigente', async () => {
    const { service } = setup();
    await expect(service.findActiveTenant('sa-1', 't-1')).resolves.toEqual({
      id: 't-1',
      schemaName: school.schemaName,
    });
  });

  it.each([
    ['no hay sesión', null],
    ['la sesión venció', { expiresAt: new Date(0), closedAt: null, tenant: school }],
    [
      'el colegio está inactivo',
      {
        expiresAt: new Date(Date.now() + 60_000),
        closedAt: null,
        tenant: { ...school, status: 'INACTIVE' },
      },
    ],
    [
      'el schema no es válido',
      {
        expiresAt: new Date(Date.now() + 60_000),
        closedAt: null,
        tenant: { ...school, schemaName: 'public' },
      },
    ],
  ])('devuelve null si %s', async (_case, session) => {
    const { service, repository } = setup();
    repository.findOpenSession.mockResolvedValue(session);
    await expect(service.findActiveTenant('sa-1', 't-1')).resolves.toBeNull();
  });
});
