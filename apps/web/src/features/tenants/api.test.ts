import { describe, expect, it } from 'vitest';
import { createTenant, fetchTenant, fetchTenants, retryProvisioning } from './api';

describe('createTenant (simulado hasta T1.8 back)', () => {
  it('devuelve el colegio en PROVISIONING con los datos enviados', async () => {
    const result = await createTenant({
      name: 'Colegio Demo A',
      daneCode: '108001000001',
      neighborhoodId: 12,
      adminEmail: 'admin@colegio-demo.edu.co',
    });

    expect(result).toMatchObject({
      name: 'Colegio Demo A',
      daneCode: '108001000001',
      status: 'PROVISIONING',
    });
    expect(result.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('lista y detalle (simulados hasta T1.13 back)', () => {
  it('filtra por estado y localidad y ordena por nombre', async () => {
    const page = await fetchTenants({ page: 1, pageSize: 20, status: 'ACTIVE' });
    expect(page.items.map((t) => t.status)).toEqual(['ACTIVE', 'ACTIVE']);

    const riomar = await fetchTenants({ page: 1, pageSize: 20, localityId: 5 });
    expect(riomar.items.map((t) => t.locality.name)).toEqual(['Riomar']);
  });

  it('busca por nombre o por código DANE', async () => {
    const byName = await fetchTenants({ page: 1, pageSize: 20, search: 'prado' });
    expect(byName.items).toHaveLength(1);

    const byDane = await fetchTenants({ page: 1, pageSize: 20, search: '108001000003' });
    expect(byDane.items[0].status).toBe('ERROR');
  });

  it('el detalle de un id que no existe responde 404', async () => {
    await expect(fetchTenant('no-existe')).rejects.toMatchObject({ status: 404 });
  });

  it('el colegio recién creado tiene detalle en PROVISIONING', async () => {
    const created = await createTenant({
      name: 'Colegio Demo Nuevo',
      daneCode: '108001000099',
      neighborhoodId: 12,
      adminEmail: 'nuevo@colegio-demo.edu.co',
    });
    const detail = await fetchTenant(created.id);
    expect(detail.status).toBe('PROVISIONING');
    expect(detail.admins[0].email).toBe('nuevo@colegio-demo.edu.co');
  });

  it('solo reintenta colegios en ERROR', async () => {
    const [failed] = (await fetchTenants({ page: 1, pageSize: 20, status: 'ERROR' })).items;
    await expect(retryProvisioning(failed.id)).resolves.toMatchObject({ status: 'PROVISIONING' });
    await expect(retryProvisioning(failed.id)).rejects.toMatchObject({ status: 409 });
  });
});
