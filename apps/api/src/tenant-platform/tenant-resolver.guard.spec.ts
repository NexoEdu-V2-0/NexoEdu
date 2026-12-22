import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@nexoedu/shared';
import { describe, expect, it, vi } from 'vitest';
import { runWithRequestContext, type RequestContextData } from '../common/context/request-context';
import { NO_CONTEXTUAL_ACCESS_KEY } from '../common/decorators/no-contextual-access.decorator';
import { TENANT_SCOPED_KEY } from '../common/decorators/tenant-scoped.decorator';
import type { AuditService } from '../core/audit/audit.service';
import type { ContextualAccessService } from '../core/contextual-access/contextual-access.service';
import type { AlertService } from '../infrastructure/alerts/alert.service';
import type { TenantContextService } from './tenant-context.service';
import { TenantGuard } from './tenant-resolver.guard';

const SCHOOL_ID = '3f2b8c1e-5a4d-4e6f-9b0a-1c2d3e4f5a6b';
const school = { id: SCHOOL_ID, schemaName: 'tenant_0123456789ab' };

function setup(role: Role, method = 'GET', header: string | null = SCHOOL_ID) {
  const tenants = { resolve: vi.fn().mockResolvedValue({ ...school, accessMode: 'NORMAL' }) };
  const audit = { log: vi.fn().mockResolvedValue(undefined) };
  const alerts = { recordSecurityEvent: vi.fn().mockResolvedValue(undefined) };
  const contextual = { findActiveTenant: vi.fn().mockResolvedValue(school) };
  const guard = new TenantGuard(
    new Reflector(),
    tenants as unknown as TenantContextService,
    audit as unknown as AuditService,
    alerts as unknown as AlertService,
    contextual as unknown as ContextualAccessService,
  );
  const handler = () => undefined;
  Reflect.defineMetadata(TENANT_SCOPED_KEY, true, handler);
  const headers = header === null ? {} : { 'x-tenant-id': header };
  const execution = {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({
      getRequest: () => ({ method, headers, route: { path: '/students/:id' } }),
    }),
  } as unknown as ExecutionContext;
  const context: RequestContextData = {
    correlationId: 'c-1',
    ip: '127.0.0.1',
    user: { id: 'u-1', role, tenantId: null, sessionId: 's-1' },
  };
  const run = () => runWithRequestContext(context, () => guard.canActivate(execution));
  return { run, context, tenants, audit, alerts, contextual, handler };
}

describe('TenantGuard con acceso contextual', () => {
  it('deja leer al superadmin con sesión vigente y marca el modo', async () => {
    const { run, context, contextual, tenants } = setup(Role.SUPER_ADMIN);
    await expect(run()).resolves.toBe(true);
    expect(context.tenant).toEqual({ ...school, accessMode: 'CONTEXTUAL_ACCESS' });
    expect(contextual.findActiveTenant).toHaveBeenCalledWith('u-1', SCHOOL_ID);
    expect(tenants.resolve).not.toHaveBeenCalled();
  });

  it.each([
    ['la cabecera no es un uuid', 'GET', 'otro-colegio'],
    ['el método escribe', 'POST', SCHOOL_ID],
  ])('responde 403 si %s, sin consultar la sesión', async (_case, method, header) => {
    const { run, context, contextual, audit, alerts } = setup(Role.SUPER_ADMIN, method, header);
    await expect(run()).rejects.toMatchObject({ status: 403 });
    expect(context.tenant).toBeUndefined();
    expect(contextual.findActiveTenant).not.toHaveBeenCalled();
    expect(audit.log).toHaveBeenCalledOnce();
    expect(alerts.recordSecurityEvent).not.toHaveBeenCalled();
  });

  it('audita cada consulta con el método y el patrón de la ruta', async () => {
    const { run, audit } = setup(Role.SUPER_ADMIN);
    await run();
    await run();
    expect(audit.log).toHaveBeenCalledTimes(2);
    expect(audit.log).toHaveBeenCalledWith({
      action: 'CONTEXTUAL_ACCESS_REQUEST',
      metadata: { method: 'GET', route: '/students/:id' },
    });
  });

  it('responde 403 en una ruta con @NoContextualAccess, aunque haya sesión', async () => {
    const { run, context, contextual, handler } = setup(Role.SUPER_ADMIN);
    Reflect.defineMetadata(NO_CONTEXTUAL_ACCESS_KEY, true, handler);
    await expect(run()).rejects.toMatchObject({ status: 403 });
    expect(context.tenant).toBeUndefined();
    expect(contextual.findActiveTenant).not.toHaveBeenCalled();
  });

  it('niega el acceso si la consulta no se pudo auditar', async () => {
    const { run, context, audit } = setup(Role.SUPER_ADMIN);
    audit.log.mockRejectedValue(new Error('sin base'));
    await expect(run()).rejects.toMatchObject({ status: 403 });
    expect(context.tenant).toBeUndefined();
  });

  it('falla cerrado si no hay sesión o Core no responde', async () => {
    const without = setup(Role.SUPER_ADMIN);
    without.contextual.findActiveTenant.mockResolvedValue(null);
    await expect(without.run()).rejects.toMatchObject({ status: 403 });

    const broken = setup(Role.SUPER_ADMIN);
    broken.contextual.findActiveTenant.mockRejectedValue(new Error('sin base'));
    await expect(broken.run()).rejects.toMatchObject({ status: 403 });
    expect(broken.context.tenant).toBeUndefined();
  });

  it('sin cabecera niega al superadmin sin auditar', async () => {
    const { run, audit } = setup(Role.SUPER_ADMIN, 'GET', null);
    await expect(run()).rejects.toMatchObject({ status: 403 });
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('ignora la cabecera de los demás roles', async () => {
    const { run, context, contextual, tenants } = setup(Role.INSTITUTION_ADMIN, 'POST', 'x');
    await expect(run()).resolves.toBe(true);
    expect(context.tenant?.accessMode).toBe('NORMAL');
    expect(tenants.resolve).toHaveBeenCalledOnce();
    expect(contextual.findActiveTenant).not.toHaveBeenCalled();
  });
});
