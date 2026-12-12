import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTenant, fetchTenant, fetchTenants, retryProvisioning } from './api';

// Respuesta ficticia de POST /tenants.
const createdTenant = {
  id: '00000000-0000-4000-8000-000000000099',
  name: 'Colegio Demo Nuevo',
  daneCode: '108001000099',
  status: 'PROVISIONING',
  // Suroccidente y no Riomar: el colegio queda en la lista simulada y no
  // debe cambiar lo que esperan las pruebas de filtros de abajo.
  locality: { id: 3, name: 'Suroccidente' },
  createdAt: '2026-12-12T13:00:00.000Z',
};

const newSchool = {
  name: 'Colegio Demo Nuevo',
  daneCode: '108001000099',
  neighborhoodId: 12,
  adminEmail: 'nuevo@colegio-demo.edu.co',
};

describe('createTenant', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json(createdTenant, { status: 202 }))),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('manda POST /api/tenants con los datos del formulario', async () => {
    const result = await createTenant(newSchool);

    expect(result).toEqual(createdTenant);
    const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/tenants');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual(newSchool);
  });

  it('el colegio recién creado tiene detalle mientras llega GET /tenants/:id', async () => {
    await createTenant(newSchool);

    const detail = await fetchTenant(createdTenant.id);
    expect(detail.status).toBe('PROVISIONING');
    expect(detail.admins[0].email).toBe('nuevo@colegio-demo.edu.co');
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

  it('solo reintenta colegios en ERROR', async () => {
    const [failed] = (await fetchTenants({ page: 1, pageSize: 20, status: 'ERROR' })).items;
    await expect(retryProvisioning(failed.id)).resolves.toMatchObject({ status: 'PROVISIONING' });
    await expect(retryProvisioning(failed.id)).rejects.toMatchObject({ status: 409 });
  });
});
