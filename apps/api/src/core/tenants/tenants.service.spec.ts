import { describe, expect, it, vi } from 'vitest';
import type { StorageService } from '../../infrastructure/storage/storage.service';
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
  logoKey: null as string | null,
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
    findPage: vi.fn().mockResolvedValue({ items: [row], total: 41 }),
    findDetail: vi.fn().mockResolvedValue(null),
    countStudents: vi.fn().mockResolvedValue(7),
    update: vi.fn().mockResolvedValue(undefined),
    deactivate: vi.fn().mockResolvedValue(true),
    activate: vi.fn().mockResolvedValue(true),
  };
  const catalogs = { assertValid: vi.fn().mockResolvedValue(undefined) };
  const provisioning = {
    provision: vi.fn().mockResolvedValue(undefined),
    isRunning: vi.fn().mockReturnValue(false),
  };
  const audit = { log: vi.fn().mockResolvedValue(undefined) };
  const storage = {
    getSignedUrl: vi.fn((key: string) => Promise.resolve(`/api/files/${key}?sig=firma`)),
  };
  const service = new TenantsService(
    repository as unknown as TenantsRepository,
    catalogs as unknown as CatalogService,
    provisioning as unknown as ProvisioningService,
    audit as unknown as AuditService,
    storage as unknown as StorageService,
  );
  return { service, repository, catalogs, provisioning, audit, storage };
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

describe('TenantsService.list', () => {
  it('convierte página y tamaño en skip/take y devuelve el total', async () => {
    const { service, repository } = setup();
    const page = await service.list({ page: 3, pageSize: 20, sort: '-createdAt', search: '' });

    expect(repository.findPage).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 40,
        take: 20,
        search: undefined,
        sort: { field: 'createdAt', direction: 'desc' },
      }),
    );
    expect(page).toMatchObject({ total: 41, page: 3, pageSize: 20, items: [{ id: 't-1' }] });
  });
});

describe('TenantsService: logo en las respuestas (HU-86)', () => {
  const key = 'logos/t-1/imagen.webp';
  const signed = `/api/files/${key}?sig=firma`;

  it('la lista firma el logo de quien lo tiene y deja null al que no', async () => {
    const { service, repository, storage } = setup();
    repository.findPage.mockResolvedValue({
      items: [
        { ...row, logoKey: key },
        { ...row, id: 't-2' },
      ],
      total: 2,
    });
    const page = await service.list({ page: 1, pageSize: 20 });

    expect(page.items.map((item) => item.logoUrl)).toEqual([signed, null]);
    expect(storage.getSignedUrl).toHaveBeenCalledTimes(1);
    expect(page.items[0]).not.toHaveProperty('logoKey');
  });

  it('el detalle y el cambio de estado también la traen', async () => {
    const { service, repository } = setup();
    repository.findDetail.mockResolvedValue({
      ...row,
      logoKey: key,
      schemaName: 'tenant_0123456789ab',
      memberships: [],
    });
    repository.findSummary.mockResolvedValue({ ...row, logoKey: key, status: 'ACTIVE' });

    await expect(service.getDetail('t-1')).resolves.toMatchObject({ logoUrl: signed });
    await expect(service.deactivate('t-1')).resolves.toMatchObject({ logoUrl: signed });
  });
});

describe('TenantsService.getDetail', () => {
  const detailRow = {
    ...row,
    schemaName: 'tenant_0123456789ab',
    schemaVersion: null,
    provisioningError: null,
    memberships: [],
  };

  it('colegio inexistente → 404', async () => {
    const { service } = setup();
    await expect(service.getDetail('no-existe')).rejects.toMatchObject({ status: 404 });
  });

  it('cuenta los estudiantes en el schema solo si el colegio está ACTIVE', async () => {
    const { service, repository } = setup();
    repository.findDetail.mockResolvedValueOnce({ ...detailRow, status: 'ACTIVE' });
    await expect(service.getDetail('t-1')).resolves.toMatchObject({ studentCount: 7 });
    expect(repository.countStudents).toHaveBeenCalledWith('tenant_0123456789ab');
  });

  it('con el colegio en PROVISIONING no toca el schema y devuelve 0', async () => {
    const { service, repository } = setup();
    repository.findDetail.mockResolvedValueOnce(detailRow);
    await expect(service.getDetail('t-1')).resolves.toMatchObject({ studentCount: 0 });
    expect(repository.countStudents).not.toHaveBeenCalled();
  });
});

describe('TenantsService.update', () => {
  const detailRow = {
    ...row,
    status: 'ACTIVE' as const,
    neighborhood: { id: 5, name: 'Villa Santos', locality: { id: 1, name: 'Riomar' } },
    address: null,
    phone: null,
    email: null,
    website: null,
    schemaName: 'tenant_0123456789ab',
    schemaVersion: null,
    provisioningError: null,
    memberships: [],
  };

  it('guarda lo que cambió y audita solo los nombres de los campos', async () => {
    const { service, repository, audit } = setup();
    repository.findDetail.mockResolvedValue(detailRow);
    await service.update('t-1', { name: 'IED Prueba', phone: '3001234567' });

    expect(repository.update).toHaveBeenCalledWith('t-1', { phone: '3001234567' });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'TENANT_UPDATED', metadata: { fields: ['phone'] } }),
    );
    expect(JSON.stringify(audit.log.mock.calls)).not.toContain('3001234567');
  });

  it('sin cambios reales no escribe ni audita', async () => {
    const { service, repository, audit, catalogs } = setup();
    repository.findDetail.mockResolvedValue(detailRow);
    await service.update('t-1', { name: 'IED Prueba', neighborhoodId: 5 });
    expect(catalogs.assertValid).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('barrio nuevo inválido → no guarda', async () => {
    const { service, repository, catalogs } = setup();
    repository.findDetail.mockResolvedValue(detailRow);
    catalogs.assertValid.mockRejectedValue(new Error('barrio inválido'));
    await expect(service.update('t-1', { neighborhoodId: 99 })).rejects.toThrow('barrio inválido');
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('colegio inexistente → 404', async () => {
    const { service } = setup();
    await expect(service.update('t-x', { name: 'Otro' })).rejects.toMatchObject({ status: 404 });
  });
});

describe('TenantsService.deactivate y activate', () => {
  it('desactiva un colegio ACTIVE y audita', async () => {
    const { service, repository, audit } = setup();
    repository.findSummary.mockResolvedValue({ ...row, status: 'ACTIVE' });
    await expect(service.deactivate('t-1')).resolves.toMatchObject({ status: 'INACTIVE' });
    expect(repository.deactivate).toHaveBeenCalledWith('t-1');
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'TENANT_DEACTIVATED', tenantId: 't-1' }),
    );
  });

  it('reactiva un colegio INACTIVE y audita', async () => {
    const { service, repository, audit } = setup();
    repository.findSummary.mockResolvedValue({ ...row, status: 'INACTIVE' });
    await expect(service.activate('t-1')).resolves.toMatchObject({ status: 'ACTIVE' });
    expect(repository.activate).toHaveBeenCalledWith('t-1');
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'TENANT_REACTIVATED' }),
    );
  });

  it('pedir el estado actual no cambia ni audita', async () => {
    const { service, repository, audit } = setup();
    repository.findSummary.mockResolvedValue({ ...row, status: 'INACTIVE' });
    await service.deactivate('t-1');
    expect(repository.deactivate).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('colegio en ERROR → 409 e inexistente → 404', async () => {
    const { service, repository } = setup();
    await expect(service.deactivate('t-1')).rejects.toMatchObject({ status: 409 });
    await expect(service.activate('t-1')).rejects.toMatchObject({ status: 409 });
    repository.findSummary.mockResolvedValue(null);
    await expect(service.activate('t-x')).rejects.toMatchObject({ status: 404 });
    expect(repository.deactivate).not.toHaveBeenCalled();
    expect(repository.activate).not.toHaveBeenCalled();
  });
});
