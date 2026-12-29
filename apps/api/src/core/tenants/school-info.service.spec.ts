import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runWithRequestContext } from '../../common/context/request-context';
import type { StorageService } from '../../infrastructure/storage/storage.service';
import { SchoolInfoService } from './school-info.service';
import type { TenantsRepository } from './tenants.repository';

const row = {
  name: 'IED Ficticia',
  address: 'Calle 1 # 2-3',
  phone: null,
  email: 'contacto@example.test',
  website: null,
  logoKey: 'logos/t1/abc.webp',
  neighborhood: { id: 7, name: 'Barrio de prueba' },
};

const repository = { findSchoolInfo: vi.fn() };
const storage = { getSignedUrl: vi.fn() };
const service = new SchoolInfoService(
  repository as unknown as TenantsRepository,
  storage as unknown as StorageService,
);

const get = () =>
  runWithRequestContext(
    {
      correlationId: 'c1',
      ip: '127.0.0.1',
      tenant: { id: 't1', schemaName: 'tenant_000000000001', accessMode: 'NORMAL' },
    },
    () => service.get(),
  );

beforeEach(() => {
  vi.resetAllMocks();
  repository.findSchoolInfo.mockResolvedValue(row);
  storage.getSignedUrl.mockResolvedValue('https://files.example.test/firmada');
});

describe('SchoolInfoService', () => {
  it('busca el colegio de la sesión y firma el logo sin exponer su clave', async () => {
    const info = await get();
    expect(repository.findSchoolInfo).toHaveBeenCalledWith('t1');
    expect(storage.getSignedUrl).toHaveBeenCalledWith(row.logoKey);
    expect(info.logoUrl).toBe('https://files.example.test/firmada');
    expect(info).not.toHaveProperty('logoKey');
    expect(JSON.stringify(info)).not.toContain(row.logoKey);
  });

  it('sin logo responde null y no firma nada', async () => {
    repository.findSchoolInfo.mockResolvedValue({ ...row, logoKey: null });
    expect((await get()).logoUrl).toBeNull();
    expect(storage.getSignedUrl).not.toHaveBeenCalled();
  });

  it('si el colegio no existe responde 404', async () => {
    repository.findSchoolInfo.mockResolvedValue(null);
    await expect(get()).rejects.toThrow(NotFoundException);
  });
});
