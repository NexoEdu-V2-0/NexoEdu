import { describe, expect, it, vi } from 'vitest';
import { runWithRequestContext } from '../../common/context/request-context';
import { BadRequestException } from '@nestjs/common';
import type { AuditRepository } from './audit.repository';
import { sanitizeAuditMetadata } from './audit.rules';
import { AuditService } from './audit.service';

/** AuditService con el repositorio simulado. */
function setup() {
  const create = vi.fn().mockResolvedValue(undefined);
  const findPage = vi.fn().mockResolvedValue({ rows: [], total: 0 });
  const findUserEmails = vi.fn().mockResolvedValue(new Map());
  const findTenantNames = vi.fn().mockResolvedValue(new Map());
  const service = new AuditService({
    create,
    findPage,
    findUserEmails,
    findTenantNames,
  } as unknown as AuditRepository);
  return { service, create, findPage, findUserEmails, findTenantNames };
}

describe('AuditService.log', () => {
  it('toma actor, IP, correlationId y colegio del contexto de la petición', async () => {
    const { service, create } = setup();
    await runWithRequestContext(
      {
        correlationId: '11111111-1111-4111-8111-111111111111',
        ip: '200.1.2.3',
        user: { id: 'u-1', role: 'INSTITUTION_ADMIN', tenantId: 't-1', sessionId: 's-1' },
        tenant: { id: 't-1', schemaName: 'tenant_aaaaaaaaaaaa', accessMode: 'NORMAL' },
      },
      () => service.log({ action: 'AUTH_LOGIN' }),
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'AUTH_LOGIN',
        actorUserId: 'u-1',
        actorRole: 'INSTITUTION_ADMIN',
        tenantId: 't-1',
        ip: '200.1.2.3',
        correlationId: '11111111-1111-4111-8111-111111111111',
        accessMode: 'NORMAL',
      }),
    );
  });

  it('funciona fuera de una petición (por ejemplo, una tarea programada)', async () => {
    const { service, create } = setup();
    await service.log({ action: 'TENANT_CREATED', tenantId: 't-2' });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ actorUserId: null, ip: null, tenantId: 't-2' }),
    );
  });

  it('nunca guarda contraseñas ni tokens en metadata', async () => {
    const { service, create } = setup();
    await service.log({
      action: 'AUTH_LOGIN_FAILED',
      metadata: { reason: 'bad_password', password: '123', refreshToken: 'abc' },
    });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: { reason: 'bad_password' } }),
    );
  });
});

describe('AuditService.log con actorUserId explícito', () => {
  const context = {
    correlationId: '11111111-1111-4111-8111-111111111111',
    ip: '200.1.2.3',
    user: { id: 'u-ctx', role: 'SUPER_ADMIN' as const, tenantId: null, sessionId: 's-1' },
  };

  it('usa el actorUserId indicado en lugar del usuario del contexto', async () => {
    const { service, create } = setup();
    await runWithRequestContext(context, () =>
      service.log({ action: 'AUTH_LOGIN_FAILED', actorUserId: 'u-login' }),
    );
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ actorUserId: 'u-login' }));
  });

  it('con actorUserId null deja la fila sin actor', async () => {
    const { service, create } = setup();
    await runWithRequestContext(context, () =>
      service.log({ action: 'AUTH_LOGIN_FAILED', actorUserId: null }),
    );
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ actorUserId: null }));
  });
});

describe('AuditService.list', () => {
  const row = {
    id: 'a-1',
    createdAt: new Date('2026-12-10T15:00:00.000Z'),
    action: 'AUTH_LOGIN',
    actorUserId: 'u-1',
    actorRole: 'SUPER_ADMIN',
    tenantId: 't-1',
    entityType: null,
    entityId: null,
    accessMode: 'NORMAL',
    ip: '1.2.3.4',
    correlationId: null,
    metadata: null,
  };

  it('pide la página con el offset correcto y busca correos y colegios una sola vez', async () => {
    const { service, findPage, findUserEmails, findTenantNames } = setup();
    findPage.mockResolvedValue({ rows: [row, { ...row, id: 'a-2' }], total: 42 });
    findUserEmails.mockResolvedValue(new Map([['u-1', 'sa@example.test']]));
    findTenantNames.mockResolvedValue(new Map([['t-1', 'Colegio Uno']]));

    const result = await service.list({
      page: 3,
      pageSize: 10,
      tenantId: 't-1',
      action: 'AUTH_LOGIN',
      from: '2026-12-01',
      to: '2026-12-02',
    });

    expect(findPage).toHaveBeenCalledWith(
      {
        tenantId: 't-1',
        action: 'AUTH_LOGIN',
        createdAt: {
          gte: new Date('2026-12-01T05:00:00.000Z'),
          lt: new Date('2026-12-03T05:00:00.000Z'),
        },
      },
      20,
      10,
    );
    expect(findUserEmails).toHaveBeenCalledWith(['u-1']);
    expect(findTenantNames).toHaveBeenCalledWith(['t-1']);
    expect(result).toMatchObject({ total: 42, page: 3, pageSize: 10 });
    expect(result.items[0]).toMatchObject({
      actorEmail: 'sa@example.test',
      tenantName: 'Colegio Uno',
      createdAt: '2026-12-10T15:00:00.000Z',
    });
  });

  it('rechaza from posterior a to sin consultar la base', async () => {
    const { service, findPage } = setup();
    await expect(
      service.list({ page: 1, pageSize: 20, from: '2026-12-05', to: '2026-12-01' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(findPage).not.toHaveBeenCalled();
  });
});

describe('sanitizeAuditMetadata', () => {
  it('sin metadata devuelve undefined', () => {
    expect(sanitizeAuditMetadata(undefined)).toBeUndefined();
  });

  it('quita claves con password, token o secret sin importar mayúsculas', () => {
    expect(
      sanitizeAuditMetadata({ NewPassword: 'x', apiSecret: 'y', accessToken: 'z', count: 2 }),
    ).toEqual({ count: 2 });
  });
});
