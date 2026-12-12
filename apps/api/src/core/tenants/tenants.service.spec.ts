import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../audit/audit.service';
import type { CatalogService } from '../catalogs/catalog.service';
import type { ProvisioningService } from '../../tenant-platform/provisioning/provisioning.service';
import { TENANT_SCHEMA_PATTERN } from '../../tenant-platform/migrations/tenant-migration.rules';
import type { TenantsRepository } from './tenants.repository';
import { TenantsService } from './tenants.service';

const row = {
  id: 't-1',
  name: 'IED Prueba',
  daneCode: '108001000001',
  status: 'PROVISIONING' as const,
  createdAt: new Date('2026-12-11T10:00:00Z'),
  neighborhood: { locality: { id: 1, name: 'Riomar' } },
};
const input = {
  name: 'IED Prueba',
  daneCode: '108001000001',
  neighborhoodId: 5,
  adminEmail: 'rectoria@colegio.edu.co',
};

function setup() {
  const repository = {
    daneCodeExists: vi.fn().mockResolvedValue(false),
    emailExists: vi.fn().mockResolvedValue(false),
    createWithAdmin: vi.fn().mockResolvedValue(row),
    findSummary: vi.fn().mockResolvedValue({ ...row, status: 'ERROR' }),
    restartProvisioning: vi.fn().mockResolvedValue(row),
  };
  const catalogs = { assertValid: vi.fn().mockResolvedValue(undefined) };
  const provisioning = {
    provision: vi.fn().mockResolvedValue(undefined),
    isRunning: vi.fn().mockReturnValue(false),
  };
  const audit = { log: vi.fn().mockResolvedValue(undefined) };
  const service = new TenantsService(
    repository as unknown as TenantsRepository,
    catalogs as unknown as CatalogService,
    provisioning as unknown as ProvisioningService,
    audit as unknown as AuditService,
  );
  return { service, repository, catalogs, provisioning, audit };
}

describe('TenantsService.create', () => {
  it('guarda el colegio con un schema aleatorio válido, audita y lanza el provisioning', async () => {
    const { service, repository, provisioning, audit } = setup();
    const summary = await service.create(input);

    const saved = repository.createWithAdmin.mock.calls[0]?.[0] as {
      schemaName: string;
      slug: string;
    };
    expect(saved.schemaName).toMatch(TENANT_SCHEMA_PATTERN);
    expect(saved.slug).toBe('ied-prueba-108001000001');
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'TENANT_CREATED', entityId: 't-1', tenantId: 't-1' }),
    );
    expect(provisioning.provision).toHaveBeenCalledWith('t-1');
    expect(summary).toMatchObject({ id: 't-1', status: 'PROVISIONING', locality: { id: 1 } });
  });

  it('la auditoría no guarda el correo del admin', async () => {
    const { service, audit } = setup();
    await service.create(input);
    expect(JSON.stringify(audit.log.mock.calls)).not.toContain('rectoria@');
  });

  it('valida el barrio contra el catálogo antes de guardar', async () => {
    const { service, catalogs, repository } = setup();
    catalogs.assertValid.mockRejectedValue(new Error('barrio inválido'));
    await expect(service.create(input)).rejects.toThrow('barrio inválido');
    expect(catalogs.assertValid).toHaveBeenCalledWith({ neighborhoodId: 5 });
    expect(repository.createWithAdmin).not.toHaveBeenCalled();
  });

  it('DANE repetido → 409 sin crear nada', async () => {
    const { service, repository, provisioning } = setup();
    repository.daneCodeExists.mockResolvedValue(true);
    await expect(service.create(input)).rejects.toMatchObject({ status: 409 });
    expect(repository.createWithAdmin).not.toHaveBeenCalled();
    expect(provisioning.provision).not.toHaveBeenCalled();
  });

  it('correo de admin que ya tiene cuenta → 409', async () => {
    const { service, repository } = setup();
    repository.emailExists.mockResolvedValue(true);
    await expect(service.create(input)).rejects.toMatchObject({ status: 409 });
    expect(repository.createWithAdmin).not.toHaveBeenCalled();
  });
});

describe('TenantsService.retryProvisioning', () => {
  it('reinicia un colegio en ERROR y vuelve a lanzar el provisioning', async () => {
    const { service, repository, provisioning } = setup();
    const summary = await service.retryProvisioning('t-1');
    expect(repository.restartProvisioning).toHaveBeenCalledWith('t-1');
    expect(provisioning.provision).toHaveBeenCalledWith('t-1');
    expect(summary.status).toBe('PROVISIONING');
  });

  it('colegio inexistente → 404', async () => {
    const { service, repository } = setup();
    repository.findSummary.mockResolvedValue(null);
    await expect(service.retryProvisioning('t-x')).rejects.toMatchObject({ status: 404 });
  });

  it('colegio que se está preparando ahora → 409', async () => {
    const { service, provisioning, repository } = setup();
    provisioning.isRunning.mockReturnValue(true);
    await expect(service.retryProvisioning('t-1')).rejects.toMatchObject({ status: 409 });
    expect(repository.restartProvisioning).not.toHaveBeenCalled();
  });

  it('colegio ACTIVE o INACTIVE → 409 sin relanzar nada', async () => {
    const { service, repository, provisioning } = setup();
    repository.restartProvisioning.mockResolvedValue(null);
    await expect(service.retryProvisioning('t-1')).rejects.toMatchObject({ status: 409 });
    expect(provisioning.provision).not.toHaveBeenCalled();
  });
});
