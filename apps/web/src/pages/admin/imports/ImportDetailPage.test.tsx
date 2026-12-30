import type { ImportBatchDetail } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { setSupportAccess } from '@/lib/support/support-store';
import { ImportDetailPage } from './ImportDetailPage';

const useImport = vi.fn<(id: string) => unknown>();
const confirmMutate = vi.fn();
const retryMutate = vi.fn();
const retryInvitations = vi.fn();
vi.mock('@/features/imports/api', () => ({
  useImport: (id: string) => useImport(id),
  useConfirmImport: () => ({ mutate: confirmMutate, isPending: false }),
  useRetryImport: () => ({ mutate: retryMutate, isPending: false }),
  useRetryInvitations: () => ({ mutate: retryInvitations, isPending: false }),
  downloadImportErrors: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function batch(overrides: Partial<ImportBatchDetail> = {}): ImportBatchDetail {
  return {
    id: 'b1',
    fileName: 'estudiantes_grado11.xlsx',
    status: 'VALID',
    totalRows: 120,
    errorCount: 0,
    newCount: 102,
    updateCount: 18,
    importedCount: 0,
    invitationsPending: null,
    uploadedByUserId: 'u1',
    createdAt: '2026-12-14T15:21:00.000Z',
    finishedAt: null,
    errors: [],
    ...overrides,
  };
}

function loaded(data: ImportBatchDetail) {
  return { isPending: false, isError: false, error: null, data };
}

function renderPage(state?: unknown) {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/admin/imports/b1', state }]}>
      <Routes>
        <Route path="/admin/imports/:id" element={<ImportDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ImportDetailPage', () => {
  beforeEach(() => {
    useImport.mockReset();
    confirmMutate.mockReset();
    retryMutate.mockReset();
    retryInvitations.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('un lote válido muestra los conteos y lleva a confirmar con la advertencia fija', () => {
    useImport.mockReturnValue(loaded(batch({ invitationsForecast: { today: 100, later: 20 } })));
    renderPage({ fromWizard: true });

    expect(screen.getByText('Archivo válido: 120 filas listas')).toBeTruthy();
    expect(screen.getByText('Ya existen y se actualizan')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(
      screen.getByText(
        'Las invitaciones salen por correo: hoy se envían 100 y las otras 20 salen otro día por el límite diario.',
      ),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar importación' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Esta carga sobrescribe datos.')).toBeTruthy();
    expect(within(dialog).getByText(/120 estudiantes de/)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar importación' }));
    expect(confirmMutate).toHaveBeenCalledWith('b1', expect.anything());
  });

  it('sin pronóstico de invitaciones no inventa números', () => {
    useImport.mockReturnValue(loaded(batch()));
    renderPage({ fromWizard: true });

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(screen.queryByText(/Las invitaciones salen/)).toBeNull();
  });

  it('un lote con errores cuenta errores y filas, y deja descargarlos', () => {
    useImport.mockReturnValue(
      loaded(
        batch({
          status: 'INVALID',
          errorCount: 3,
          newCount: 0,
          updateCount: 0,
          errors: [
            {
              rowNumber: 4,
              column: 'numero_documento',
              code: 'DOCUMENT_IN_OTHER_SCHOOL',
              message: 'El documento ya existe en otro colegio.',
            },
            {
              rowNumber: 9,
              column: 'fecha_nacimiento',
              code: 'INVALID_FORMAT',
              message: 'Usa el formato AAAA-MM-DD.',
            },
            {
              rowNumber: 9,
              column: 'barrio',
              code: 'NEIGHBORHOOD_NOT_IN_LOCALITY',
              message: 'El barrio no pertenece a la localidad indicada.',
            },
          ],
        }),
      ),
    );
    renderPage();

    expect(screen.getByRole('alert').textContent).toContain(
      'El archivo tiene 3 errores en 2 filas',
    );
    expect(screen.getByText('120 filas leídas · 118 correctas · 2 con errores')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Descargar errores' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Subir otro archivo' }).getAttribute('href')).toBe(
      '/admin/imports/new',
    );
  });

  it('desde el historial, una carga importada muestra resultado y línea de tiempo', () => {
    useImport.mockReturnValue(
      loaded(
        batch({
          fileName: 'estudiantes_grado10.xlsx',
          status: 'IMPORTED',
          totalRows: 98,
          newCount: 80,
          importedCount: 98,
          finishedAt: '2026-12-11T21:03:00.000Z',
        }),
      ),
    );
    renderPage();

    expect(
      screen.getByRole('heading', { level: 1, name: 'estudiantes_grado10.xlsx' }),
    ).toBeTruthy();
    expect(screen.getByText('98 estudiantes')).toBeTruthy();
    expect(screen.getByText('Línea de tiempo')).toBeTruthy();
    expect(screen.getByText('Importación guardada')).toBeTruthy();
    // Sin invitaciones en el lote no se muestra la barra.
    expect(screen.queryByText('Invitaciones')).toBeNull();
  });

  it('una carga que falló deja intentarlo de nuevo', () => {
    useImport.mockReturnValue(loaded(batch({ status: 'FAILED' })));
    renderPage();

    expect(screen.getByText('No se pudo guardar la importación')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Intentar de nuevo' }));
    expect(retryMutate).toHaveBeenCalledWith('b1', expect.anything());
  });

  it('una carga que chocó con datos nuevos no ofrece reintentar', () => {
    useImport.mockReturnValue(loaded(batch({ status: 'FAILED', failureReason: 'CONFLICT' })));
    renderPage();

    expect(screen.queryByRole('button', { name: 'Intentar de nuevo' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Subir otro archivo' })).toBeTruthy();
  });

  it.each(['VALIDATING', 'IMPORTING'] as const)('un lote atascado en %s se reintenta', (status) => {
    useImport.mockReturnValue(loaded(batch({ status, stalled: true })));
    renderPage();

    expect(screen.getByText('La carga se detuvo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Intentar de nuevo' }));
    expect(retryMutate).toHaveBeenCalledWith('b1', expect.anything());
  });

  it('mientras se revisa muestra el avance', () => {
    useImport.mockReturnValue(loaded(batch({ status: 'VALIDATING', progress: 45 })));
    renderPage();

    const bar = screen.getByRole('progressbar', { name: 'Avance de la revisión' });
    expect(bar.getAttribute('aria-valuenow')).toBe('45');
    expect(screen.getByText('45 %')).toBeTruthy();
  });

  it.each([undefined, { fromWizard: true }])(
    'reenvía las invitaciones fallidas del lote (estado %o)',
    (state) => {
      useImport.mockReturnValue(
        loaded(batch({ status: 'IMPORTED', invitationsTotal: 100, invitationsFailed: 2 })),
      );
      renderPage(state);

      fireEvent.click(screen.getByRole('button', { name: 'Reenviar invitaciones fallidas' }));
      expect(retryInvitations).toHaveBeenCalledTimes(1);
    },
  );

  it('sin invitaciones fallidas no ofrece reenviar', () => {
    useImport.mockReturnValue(
      loaded(batch({ status: 'IMPORTED', invitationsTotal: 100, invitationsFailed: 0 })),
    );
    renderPage();

    expect(screen.queryByRole('button', { name: 'Reenviar invitaciones fallidas' })).toBeNull();
  });

  it('el resultado usa los conteos reales de cambios e invitaciones', () => {
    useImport.mockReturnValue(
      loaded(
        batch({
          status: 'IMPORTED',
          importedCount: 120,
          unchangedCount: 8,
          invitationsTotal: 100,
          invitationsSent: 60,
          invitationsPending: 38,
          invitationsFailed: 2,
        }),
      ),
    );
    renderPage();

    expect(
      screen.getByRole('img', { name: '102 nuevos, 10 actualizados y 8 sin cambios' }),
    ).toBeTruthy();
    expect(screen.getByText('60 de 100 enviadas')).toBeTruthy();
    expect(screen.getByText('38 en espera')).toBeTruthy();
    expect(screen.getByText(/2 sin poder enviarse/)).toBeTruthy();
  });

  // 400 es lo que responde la API cuando el id del enlace está mal escrito.
  it.each([404, 400])('con un %i muestra "No encontramos esta carga"', (status) => {
    useImport.mockReturnValue({
      isPending: false,
      isError: true,
      error: new ApiError(status, {
        statusCode: status,
        code: 'NOT_FOUND',
        message: 'No existe.',
        correlationId: 'c',
      }),
      data: undefined,
    });
    renderPage();

    expect(screen.getByText('No encontramos esta carga')).toBeTruthy();
  });

  it('en modo soporte no ofrece descargar los errores ni subir otro archivo', () => {
    setSupportAccess({
      tenantId: 't1',
      tenantName: 'Colegio',
      expiresAt: '2027-01-05T15:30:00.000Z',
    });
    useImport.mockReturnValue(loaded(batch({ status: 'INVALID', errorCount: 1 })));
    renderPage();
    expect(screen.queryByRole('button', { name: 'Descargar errores' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Subir otro archivo' })).toBeNull();
    expect(screen.getByText(/no está disponible en modo soporte/)).toBeDefined();
    setSupportAccess(null);
  });

  it('en modo soporte una carga válida se ve sin poder confirmarla', () => {
    setSupportAccess({
      tenantId: 't1',
      tenantName: 'Colegio',
      expiresAt: '2027-01-05T15:30:00.000Z',
    });
    useImport.mockReturnValue(loaded(batch()));
    renderPage();
    expect(screen.getByText(/Archivo válido/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Continuar' })).toBeNull();
    setSupportAccess(null);
  });
});
