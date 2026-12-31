import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@nexoedu/shared';
import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../core/audit/audit.service';
import type { CatalogService } from '../../core/catalogs/catalog.service';
import type { ConsentsRepository } from '../../modules/consents/consents.repository';
import { ConsentsService } from '../../modules/consents/consents.service';
import type { TenantContextService } from '../../tenant-platform/tenant-context.service';
import { RequestContext, runWithRequestContext } from '../context/request-context';
import { ALLOW_WITHOUT_CONSENT_KEY } from '../decorators/allow-without-consent.decorator';
import { ConsentGuard } from './consent.guard';

const user = { id: 'user-1', role: Role.STUDENT, tenantId: 'school-1', sessionId: 'session-1' };
const tenant = { id: 'school-1', schemaName: 'tenant_0123456789ab', accessMode: 'NORMAL' } as const;
const context = { correlationId: 'request-1', ip: '127.0.0.1', user };
const student = { id: 'student-1', birthDate: new Date('2010-01-01'), consentRecords: [] };

function setup() {
  const repository = { studentConsent: vi.fn() };
  const tenants = { resolve: vi.fn().mockResolvedValue(tenant) };
  const consents = new ConsentsService(
    repository as unknown as ConsentsRepository,
    { assertValid: vi.fn() } as unknown as CatalogService,
    { log: vi.fn() } as unknown as AuditService,
  );
  const guard = new ConsentGuard(
    new Reflector(),
    tenants as unknown as TenantContextService,
    consents,
  );
  const handler = () => undefined;
  class TestController {}
  const execution = {
    getHandler: () => handler,
    getClass: () => TestController,
  } as unknown as ExecutionContext;
  return { guard, execution, handler, tenants, repository };
}

describe('ConsentGuard', () => {
  it('deja pasar una petición de administrador sin consultar el consentimiento', async () => {
    const { guard, execution, tenants, repository } = setup();
    const admin = { ...user, role: Role.INSTITUTION_ADMIN };
    await expect(
      runWithRequestContext({ ...context, user: admin }, () => guard.canActivate(execution)),
    ).resolves.toBe(true);
    expect(tenants.resolve).not.toHaveBeenCalled();
    expect(repository.studentConsent).not.toHaveBeenCalled();
  });

  it('deja al estudiante acceder a una ruta que permite completar el consentimiento', async () => {
    const { guard, execution, handler, repository } = setup();
    Reflect.defineMetadata(ALLOW_WITHOUT_CONSENT_KEY, true, handler);
    await expect(runWithRequestContext(context, () => guard.canActivate(execution))).resolves.toBe(
      true,
    );
    expect(repository.studentConsent).not.toHaveBeenCalled();
  });

  it('deniega el acceso si no se resuelve un colegio para la sesión', async () => {
    const { guard, execution, tenants, repository } = setup();
    tenants.resolve.mockResolvedValue(null);
    await expect(
      runWithRequestContext(context, () => guard.canActivate(execution)),
    ).rejects.toMatchObject({ status: 403 });
    expect(repository.studentConsent).not.toHaveBeenCalled();
  });

  it.each([
    { scenario: 'sin perfil', result: null },
    { scenario: 'sin aceptación vigente', result: student },
  ])('deniega el acceso de un estudiante $scenario', async ({ result }) => {
    const { guard, execution, tenants, repository } = setup();
    repository.studentConsent.mockResolvedValue(result);
    await expect(
      runWithRequestContext({ ...context, tenant }, () => guard.canActivate(execution)),
    ).rejects.toMatchObject({ status: 403, response: { code: 'CONSENT_REQUIRED' } });
    expect(tenants.resolve).not.toHaveBeenCalled();
    expect(repository.studentConsent).toHaveBeenCalledWith(user.id);
  });

  it('consulta el consentimiento vigente dentro del colegio resuelto', async () => {
    const { guard, execution, tenants, repository } = setup();
    repository.studentConsent.mockImplementation(async () => {
      expect(RequestContext.getTenantOrThrow()).toEqual(tenant);
      return { ...student, consentRecords: [{ givenBy: 'GUARDIAN' }] };
    });
    await expect(runWithRequestContext(context, () => guard.canActivate(execution))).resolves.toBe(
      true,
    );
    expect(tenants.resolve).toHaveBeenCalledWith(user);
    expect(repository.studentConsent).toHaveBeenCalledWith(user.id);
  });
});
