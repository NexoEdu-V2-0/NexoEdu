import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ErrorCode, type TenantDetail } from '@nexoedu/shared';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '@/layouts/AppLayout';
import { ApiError, apiFetch } from '@/lib/api/client';
import { getSupportAccess, setSupportAccess } from '@/lib/support/support-store';
import { RequireRole } from '@/routes/RequireRole';
import { RequireWriteAccess } from '@/routes/RequireWriteAccess';
import { OpenSupportDialog } from './components/OpenSupportDialog';

const openAccess = vi.fn();
const closeSupportAccess = vi.fn();
vi.mock('./api', () => ({
  useOpenSupportAccess: () => ({ mutateAsync: openAccess }),
  closeSupportAccess: () => closeSupportAccess(),
}));
vi.mock('@/lib/auth/session', () => ({
  useSession: () => ({
    status: 'authenticated',
    logout: vi.fn(),
    user: {
      id: 'u-1',
      email: 'superadmin@nexoedu.test',
      role: 'SUPER_ADMIN',
      tenantId: null,
      tenantName: null,
      mustConsent: false,
    },
  }),
}));
vi.mock('@/features/school/api', () => ({ useSchoolLogo: () => ({ data: undefined }) }));
vi.mock('@/features/notifications/components/NotificationBell', () => ({
  NotificationBell: () => <button type="button">Notificaciones</button>,
}));
vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }));

const school = { id: 't1', name: 'Colegio El Prado' } as TenantDetail;

function renderApp(path: string) {
  const router = createMemoryRouter(
    [
      {
        element: <AppLayout />,
        children: [
          {
            element: <RequireRole role="SUPER_ADMIN" />,
            children: [
              { path: '/superadmin/dashboard', element: <p>Inicio superadmin</p> },
              {
                path: '/superadmin/schools/:id',
                element: (
                  <>
                    <p>Detalle del colegio</p>
                    <OpenSupportDialog school={school} open onOpenChange={() => {}} />
                  </>
                ),
              },
            ],
          },
          {
            element: <RequireRole role="INSTITUTION_ADMIN" />,
            children: [
              { path: '/admin/students', element: <p>Lista de estudiantes</p> },
              { path: '/admin/dashboard', element: <p>Tablero del colegio</p> },
              {
                element: <RequireWriteAccess />,
                children: [{ path: '/admin/students/new', element: <p>Formulario</p> }],
              },
            ],
          },
        ],
      },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

function enter(minutes = 30) {
  setSupportAccess({
    tenantId: 't1',
    tenantName: school.name,
    expiresAt: new Date(Date.now() + minutes * 60_000).toISOString(),
  });
}

describe('modo soporte', () => {
  beforeEach(() => {
    closeSupportAccess.mockResolvedValue(undefined);
  });
  afterEach(() => {
    cleanup();
    setSupportAccess(null);
    vi.clearAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('entra con un motivo y muestra las pantallas del colegio', async () => {
    openAccess.mockResolvedValue({
      tenantId: 't1',
      expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    });
    renderApp('/superadmin/schools/t1');
    fireEvent.change(screen.getByLabelText(/Motivo del acceso/), {
      target: { value: 'Revisar una carga con errores' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar en modo soporte' }));

    // Monta el diálogo y todo el layout: con la máquina cargada pasa del segundo por defecto.
    expect(await screen.findByText('Lista de estudiantes', {}, { timeout: 4000 })).toBeDefined();
    expect(openAccess).toHaveBeenCalledWith({ reason: 'Revisar una carga con errores' });
    expect(screen.getByRole('region', { name: 'Modo soporte' }).textContent).toContain(
      'Colegio El Prado',
    );
    expect(screen.getByRole('link', { name: 'Carga masiva' })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Colegios' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Notificaciones' })).toBeNull();
  });

  it('no manda un motivo corto, y un 400 sale bajo el campo', async () => {
    renderApp('/superadmin/schools/t1');
    const reason = screen.getByLabelText(/Motivo del acceso/);
    const submit = screen.getByRole('button', { name: 'Entrar en modo soporte' });
    fireEvent.change(reason, { target: { value: 'corto' } });
    fireEvent.click(submit);
    expect(await screen.findByText(/entre 10 y 300 caracteres/)).toBeDefined();
    expect(openAccess).not.toHaveBeenCalled();

    openAccess.mockRejectedValue(
      new ApiError(400, {
        statusCode: 400,
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Motivo no válido.',
        correlationId: 'c',
      }),
    );
    fireEvent.change(reason, { target: { value: 'Un motivo suficiente' } });
    fireEvent.click(submit);
    expect(await screen.findByText('Motivo no válido.')).toBeDefined();
    expect(getSupportAccess()).toBeNull();
  });

  it('al salir vuelve al detalle del colegio y cierra el acceso', async () => {
    enter();
    renderApp('/admin/students');
    fireEvent.click(screen.getByRole('button', { name: 'Salir del modo soporte' }));
    expect(await screen.findByText('Detalle del colegio')).toBeDefined();
    await waitFor(() => expect(getSupportAccess()).toBeNull());
    expect(closeSupportAccess).toHaveBeenCalledOnce();
    expect(screen.queryByRole('region', { name: 'Modo soporte' })).toBeNull();
    // No pasó por el inicio del superadmin al cerrarse la sección del colegio.
    expect(screen.queryByText('Inicio superadmin')).toBeNull();
  });

  it('avisa cuando falta poco y saca al vencer', async () => {
    vi.useFakeTimers();
    enter(6);
    renderApp('/admin/students');
    expect(screen.getByText('Vence en')).toBeDefined();
    await act(() => vi.advanceTimersByTimeAsync(61_000));
    expect(screen.getByText('Vence pronto')).toBeDefined();
    await act(() => vi.advanceTimersByTimeAsync(5 * 60_000));
    expect(screen.getByText('Detalle del colegio')).toBeDefined();
    expect(getSupportAccess()).toBeNull();
    expect(toast.info).toHaveBeenCalledOnce();
    // Ya venció en la API: no hace falta cerrarlo.
    expect(closeSupportAccess).not.toHaveBeenCalled();
  });

  it('saca si la API deja de aceptar el acceso', async () => {
    enter();
    renderApp('/admin/students');
    const forbidden = { statusCode: 403, code: 'FORBIDDEN', message: 'No.', correlationId: 'c' };
    vi.stubGlobal('fetch', async () => Response.json(forbidden, { status: 403 }));
    await act(async () => {
      await expect(apiFetch('/students')).rejects.toMatchObject({ status: 403 });
    });
    expect(await screen.findByText('Detalle del colegio')).toBeDefined();
    await waitFor(() => expect(toast.info).toHaveBeenCalledOnce());
    expect(getSupportAccess()).toBeNull();
  });

  it('no abre los formularios del colegio aunque se llegue con el enlace', async () => {
    enter();
    renderApp('/admin/students/new');
    expect(await screen.findByText('Tablero del colegio')).toBeDefined();
    expect(screen.queryByText('Formulario')).toBeNull();
  });

  it('sin acceso abierto, el superadmin no entra a la sección del colegio', async () => {
    renderApp('/admin/students');
    expect(await screen.findByText('Inicio superadmin')).toBeDefined();
  });
});
