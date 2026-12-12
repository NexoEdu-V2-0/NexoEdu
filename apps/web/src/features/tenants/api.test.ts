import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTenant, fetchTenant, fetchTenants, retryProvisioning } from './api';

// Colegio ficticio que "responde" la API.
const tenant = {
  id: '00000000-0000-4000-8000-000000000099',
  name: 'Colegio Demo Nuevo',
  daneCode: '108001000099',
  status: 'PROVISIONING',
  locality: { id: 3, name: 'Suroccidente' },
  createdAt: '2026-12-12T13:00:00.000Z',
};

// Devuelve la URL, el método y el cuerpo de la única llamada a fetch.
function lastRequest() {
  const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
  return { url, method: init.method ?? 'GET', body: init.body };
}

describe('API de colegios', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json(tenant, { status: 200 }))),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('createTenant manda POST /api/tenants con los datos del formulario', async () => {
    const request = {
      name: 'Colegio Demo Nuevo',
      daneCode: '108001000099',
      neighborhoodId: 12,
      adminEmail: 'nuevo@colegio-demo.edu.co',
    };

    await expect(createTenant(request)).resolves.toEqual(tenant);
    const { url, method, body } = lastRequest();
    expect([url, method]).toEqual(['/api/tenants', 'POST']);
    expect(JSON.parse(String(body))).toEqual(request);
  });

  it('fetchTenants manda solo los filtros que tienen valor', async () => {
    await fetchTenants({ page: 2, pageSize: 20, status: 'ERROR', localityId: 5 });

    expect(lastRequest()).toMatchObject({
      url: '/api/tenants?page=2&pageSize=20&status=ERROR&localityId=5',
      method: 'GET',
    });
  });

  it('fetchTenant pide GET /api/tenants/:id', async () => {
    await fetchTenant(tenant.id);

    expect(lastRequest().url).toBe(`/api/tenants/${tenant.id}`);
  });

  it('retryProvisioning manda POST /api/tenants/:id/retry-provisioning', async () => {
    await retryProvisioning(tenant.id);

    expect(lastRequest()).toMatchObject({
      url: `/api/tenants/${tenant.id}/retry-provisioning`,
      method: 'POST',
    });
  });
});
