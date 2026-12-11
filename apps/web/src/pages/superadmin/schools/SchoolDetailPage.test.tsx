import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantDetail } from '@/features/tenants/types';
import { ApiError } from '@/lib/api/client';
import { SchoolDetailPage } from './SchoolDetailPage';

const useTenant = vi.fn<(id: string) => unknown>();
const mutate = vi.fn();
vi.mock('@/features/tenants/api', () => ({
  useTenant: (id: string) => useTenant(id),
  useRetryProvisioning: () => ({ mutate, isPending: false }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function school(overrides: Partial<TenantDetail> = {}): TenantDetail {
  return {
    id: 'id-1',
    name: 'Colegio Demo Uno',
    daneCode: '108001000001',
    status: 'ACTIVE',
    locality: { id: 5, name: 'Riomar' },
    createdAt: '2026-12-01T15:00:00.000Z',
    admins: [{ id: 'a-1', email: 'admin1@colegio-demo.edu.co', status: 'PENDING_ACTIVATION' }],
    studentCount: 1250,
    schemaVersion: '20261210000000_init_tenant',
    provisioningError: null,
    ...overrides,
  };
}

function loaded(data: TenantDetail) {
  return { isPending: false, isError: false, error: null, data };
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/superadmin/schools/id-1']}>
      <Routes>
        <Route path="/superadmin/schools/:id" element={<SchoolDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('SchoolDetailPage', () => {
  beforeEach(() => {
    useTenant.mockReset();
    mutate.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('muestra los datos, los admins, los estudiantes y la versión del schema', () => {
    useTenant.mockReturnValue(loaded(school()));
    renderPage();

    expect(useTenant).toHaveBeenCalledWith('id-1');
    expect(screen.getByText('Colegio Demo Uno')).toBeDefined();
    expect(screen.getByText('Riomar')).toBeDefined();
    expect(screen.getByText('1.250')).toBeDefined();
    expect(screen.getByText('20261210000000_init_tenant')).toBeDefined();
    expect(screen.getByText('admin1@colegio-demo.edu.co')).toBeDefined();
    expect(screen.getByText('Invitación pendiente')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('en ERROR muestra el motivo y reintenta la preparación', () => {
    useTenant.mockReturnValue(
      loaded(school({ status: 'ERROR', provisioningError: 'No se pudo crear el schema.' })),
    );
    renderPage();

    expect(screen.getByRole('alert').textContent).toContain('No se pudo crear el schema.');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(mutate).toHaveBeenCalledWith('id-1', expect.any(Object));
  });

  it('en PROVISIONING avisa que la página se actualiza sola', () => {
    useTenant.mockReturnValue(loaded(school({ status: 'PROVISIONING', schemaVersion: null })));
    renderPage();

    expect(screen.getByText(/Esta página se actualiza sola/)).toBeDefined();
    expect(screen.getByText('Sin migraciones todavía')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('si el colegio no existe muestra un aviso y el enlace de vuelta', () => {
    const error = new ApiError(404, {
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'No encontramos ese colegio.',
      correlationId: 'c-1',
    });
    useTenant.mockReturnValue({ isPending: false, isError: true, error, data: undefined });
    renderPage();

    expect(screen.getByText('No encontramos este colegio')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Volver a colegios' })).toBeDefined();
  });
});
