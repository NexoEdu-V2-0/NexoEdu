import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantDetail } from '@nexoedu/shared';
import { ApiError } from '@/lib/api/client';
import { SchoolDetailPage } from './SchoolDetailPage';

const useTenant = vi.fn<(id: string) => unknown>();
const mutate = vi.fn();
const createAdmin = vi.fn();
const updateStatus = vi.fn();
const resend = vi.fn();
vi.mock('@/features/tenants/api', () => ({
  useTenant: (id: string) => useTenant(id),
  useRetryProvisioning: () => ({ mutate, isPending: false }),
  useCreateTenantAdmin: () => ({ mutateAsync: createAdmin, isPending: false }),
  useUpdateTenantAdminStatus: () => ({ mutateAsync: updateStatus, isPending: false }),
  useResendAdminInvitation: () => ({ mutateAsync: resend, isPending: false }),
}));
const toastSuccess = vi.fn();
vi.mock('sonner', () => ({
  toast: { success: (...args: unknown[]) => toastSuccess(...args), error: vi.fn() },
}));

function school(overrides: Partial<TenantDetail> = {}): TenantDetail {
  return {
    id: 'id-1',
    name: 'Colegio Demo Uno',
    daneCode: '108001000001',
    status: 'ACTIVE',
    locality: { id: 5, name: 'Riomar' },
    createdAt: '2026-12-01T15:00:00.000Z',
    admins: [
      { id: 'a-1', email: 'rectoria@colegio-demo.edu.co', status: 'ACTIVE' },
      { id: 'a-2', email: 'coordinacion@colegio-demo.edu.co', status: 'PENDING_ACTIVATION' },
      { id: 'a-3', email: 'secretaria@colegio-demo.edu.co', status: 'DISABLED' },
    ],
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

// La sección se pinta dos veces (tabla en escritorio y tarjetas en el celular);
// en jsdom las dos existen, así que las pruebas usan la tabla.
function adminRow(email: string) {
  const table = within(screen.getByRole('table'));
  return within(table.getByRole('row', { name: new RegExp(email) }));
}

describe('SchoolDetailPage', () => {
  beforeEach(() => {
    useTenant.mockReset();
    mutate.mockReset();
    createAdmin.mockReset();
    updateStatus.mockReset();
    resend.mockReset();
    toastSuccess.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('muestra los datos del colegio y la versión del schema', () => {
    useTenant.mockReturnValue(loaded(school()));
    renderPage();

    expect(useTenant).toHaveBeenCalledWith('id-1');
    expect(screen.getByRole('heading', { name: 'Colegio Demo Uno' })).toBeDefined();
    expect(screen.getByText('DANE 108001000001 · Riomar')).toBeDefined();
    expect(screen.getByText('1.250')).toBeDefined();
    expect(screen.getByText('20261210000000_init_tenant')).toBeDefined();
    expect(screen.getByText('01/12/2026')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('muestra el barrio solo si la API lo manda (pendiente back)', () => {
    useTenant.mockReturnValue(loaded(school()));
    renderPage();
    expect(screen.queryByText('Barrio')).toBeNull();
    cleanup();

    useTenant.mockReturnValue(loaded(school({ neighborhood: { id: 51, name: 'El Prado' } })));
    renderPage();
    expect(screen.getByText('Barrio')).toBeDefined();
    expect(screen.getByText('El Prado')).toBeDefined();
  });

  it('ofrece las acciones de cada admin según su estado', () => {
    useTenant.mockReturnValue(loaded(school()));
    renderPage();

    const active = adminRow('rectoria@colegio-demo.edu.co');
    expect(active.getByText('Activo')).toBeDefined();
    expect(active.getByRole('button', { name: 'Desactivar' })).toBeDefined();
    expect(active.queryByRole('button', { name: 'Reenviar invitación' })).toBeNull();

    const pending = adminRow('coordinacion@colegio-demo.edu.co');
    expect(pending.getByText('Pendiente de activación')).toBeDefined();
    expect(pending.getByRole('button', { name: 'Reenviar invitación' })).toBeDefined();
    expect(pending.getByRole('button', { name: 'Desactivar' })).toBeDefined();

    const disabled = adminRow('secretaria@colegio-demo.edu.co');
    expect(disabled.getByText('Desactivado')).toBeDefined();
    expect(disabled.getByRole('button', { name: 'Activar' })).toBeDefined();
  });

  it('desactiva solo después de confirmar', async () => {
    useTenant.mockReturnValue(loaded(school()));
    updateStatus.mockResolvedValue({
      id: 'a-1',
      email: 'rectoria@colegio-demo.edu.co',
      status: 'DISABLED',
    });
    renderPage();

    fireEvent.click(
      adminRow('rectoria@colegio-demo.edu.co').getByRole('button', { name: 'Desactivar' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('¿Desactivar este administrador?')).toBeDefined();
    expect(updateStatus).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Desactivar' }));
    await waitFor(() =>
      expect(updateStatus).toHaveBeenCalledWith({ userId: 'a-1', status: 'DISABLED' }),
    );
  });

  it('reenvía la invitación y lo avisa', async () => {
    useTenant.mockReturnValue(loaded(school()));
    resend.mockResolvedValue(undefined);
    renderPage();

    fireEvent.click(
      adminRow('coordinacion@colegio-demo.edu.co').getByRole('button', {
        name: 'Reenviar invitación',
      }),
    );

    await waitFor(() => expect(resend).toHaveBeenCalledWith('a-2'));
    expect(toastSuccess).toHaveBeenCalledWith('Invitación reenviada', {
      description:
        'Enviamos un enlace nuevo a coordinacion@colegio-demo.edu.co. El anterior ya no sirve.',
    });
  });

  it('activa a un admin desactivado sin pedir confirmación', async () => {
    useTenant.mockReturnValue(loaded(school()));
    updateStatus.mockResolvedValue({
      id: 'a-3',
      email: 'secretaria@colegio-demo.edu.co',
      status: 'ACTIVE',
    });
    renderPage();

    fireEvent.click(
      adminRow('secretaria@colegio-demo.edu.co').getByRole('button', { name: 'Activar' }),
    );

    await waitFor(() =>
      expect(updateStatus).toHaveBeenCalledWith({ userId: 'a-3', status: 'ACTIVE' }),
    );
  });

  it('al agregar un correo que ya tiene cuenta muestra el error en el campo', async () => {
    useTenant.mockReturnValue(loaded(school()));
    createAdmin.mockRejectedValue(
      new ApiError(409, {
        statusCode: 409,
        code: 'CONFLICT',
        message: 'Este correo ya tiene una cuenta en NexoEdu. Usa otro correo.',
        correlationId: 'c-409',
      }),
    );
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Agregar administrador' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Correo/), {
      target: { value: 'Rectoria@Colegio-Demo.edu.co' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar invitación' }));

    expect(
      await within(dialog).findByText(
        'Este correo ya tiene una cuenta en NexoEdu. Usa otro correo.',
      ),
    ).toBeDefined();
    expect(createAdmin).toHaveBeenCalledWith({ email: 'rectoria@colegio-demo.edu.co' });
  });

  it('agrega un admin y avisa que se envió la invitación', async () => {
    useTenant.mockReturnValue(loaded(school()));
    createAdmin.mockResolvedValue({
      id: 'a-4',
      email: 'orientacion@colegio-demo.edu.co',
      status: 'PENDING_ACTIVATION',
    });
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Agregar administrador' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Correo/), {
      target: { value: 'orientacion@colegio-demo.edu.co' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar invitación' }));

    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith('Invitación enviada', {
        description: 'Enviamos un enlace de activación a orientacion@colegio-demo.edu.co.',
      }),
    );
  });

  it('si el colegio no está activo no deja agregar admins ni reenviar invitaciones', () => {
    useTenant.mockReturnValue(loaded(school({ status: 'INACTIVE' })));
    renderPage();

    expect(screen.queryByRole('button', { name: 'Agregar administrador' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reenviar invitación' })).toBeNull();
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
