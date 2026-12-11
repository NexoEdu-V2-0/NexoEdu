import { describe, expect, it, vi } from 'vitest';
import { runWithRequestContext } from '../../common/context/request-context';
import type { AuditRepository } from './audit.repository';
import { sanitizeAuditMetadata } from './audit.rules';
import { AuditService } from './audit.service';

/** AuditService con el repositorio simulado. */
function setup() {
  const create = vi.fn().mockResolvedValue(undefined);
  const service = new AuditService({ create } as unknown as AuditRepository);
  return { service, create };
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
