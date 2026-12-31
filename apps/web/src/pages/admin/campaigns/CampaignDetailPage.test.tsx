import type { CampaignDetail, CampaignFollowUp, CampaignOrigin } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FollowUpFilters } from '@/features/campaigns/follow-up.rules';
import { buildCampaign } from '@/features/campaigns/testing';
import { ApiError } from '@/lib/api/client';
import { DistrictCampaignDetailPage } from '@/pages/superadmin/campaigns/DistrictCampaignDetailPage';
import { setSupportAccess } from '@/lib/support/support-store';
import { CampaignDetailPage } from './CampaignDetailPage';

const useCampaign = vi.fn<(origin: CampaignOrigin, id: string) => unknown>();
const useCampaignFollowUp =
  vi.fn<(origin: CampaignOrigin, id: string, filters: FollowUpFilters) => unknown>();
const downloadFollowUpXlsx = vi.fn();
const updateCampaign = vi.fn();
const discardCampaign = vi.fn();
vi.mock('@/features/campaigns/api', () => ({
  useRemindCampaign: () => ({ mutate: vi.fn(), isPending: false }),
  useCampaign: (origin: CampaignOrigin, id: string) => useCampaign(origin, id),
  useCampaignFollowUp: (origin: CampaignOrigin, id: string, filters: FollowUpFilters) =>
    useCampaignFollowUp(origin, id, filters),
  useUpdateCampaign: () => ({ mutateAsync: updateCampaign, isPending: false }),
  useDiscardCampaign: () => ({ mutateAsync: discardCampaign, isPending: false }),
  downloadFollowUpXlsx: (...args: unknown[]) => downloadFollowUpXlsx(...args),
}));
vi.mock('@/features/catalogs/api', () => ({
  useCatalogs: () => ({ data: { grades: [{ code: '11', name: '11°' }], localities: [] } }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const followUp: CampaignFollowUp = {
  eligible: 4,
  enrolled: 1,
  updated: 2,
  missing: 2,
  percentUpdated: 50,
  students: {
    items: [
      {
        studentId: 's1',
        firstNames: 'Daniela',
        lastNames: 'Ariza',
        gradeCode: '11',
        groupName: 'A',
        schoolName: 'Colegio El Prado',
        enrollmentStatus: null,
        enrolledAt: null,
        enrollmentUpdatedAt: null,
      },
    ],
    total: 4,
    page: 1,
    pageSize: 20,
  },
};

function renderPage(campaign: CampaignDetail, page = <CampaignDetailPage />) {
  useCampaign.mockReturnValue({ data: campaign, isPending: false, isError: false, error: null });
  useCampaignFollowUp.mockReturnValue({ data: followUp, isError: false, error: null });
  render(
    <MemoryRouter initialEntries={['/c/c1']}>
      <Routes>
        <Route path="/c/:id" element={page} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('CampaignDetailPage', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('descarta un borrador solo después de confirmar (HU-107F)', async () => {
    renderPage(buildCampaign({ status: 'DRAFT', canDiscard: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Descartar borrador' }));
    expect(discardCampaign).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Descartar borrador' }));
    await waitFor(() => expect(discardCampaign).toHaveBeenCalledOnce());
  });

  it('una campaña publicada no ofrece descartarla', () => {
    renderPage(buildCampaign());
    expect(screen.queryByRole('button', { name: 'Descartar borrador' })).toBeNull();
  });

  it('muestra las cifras y el avance', () => {
    renderPage(buildCampaign());
    expect(screen.getByText('2 de 4 actualizaron sus datos')).toBeDefined();
    expect(
      screen.getByRole('img', { name: 'Avance de la campaña: 50 % actualizaron' }),
    ).toBeDefined();
    expect(screen.getAllByText('Faltante').length).toBeGreaterThan(0);
    expect(screen.queryByText('Colegio El Prado')).toBeNull();
  });

  it('filtra por estado y exporta con el mismo filtro', async () => {
    downloadFollowUpXlsx.mockResolvedValue(undefined);
    renderPage(buildCampaign());
    const filters = within(screen.getByRole('group', { name: 'Filtrar por estado' }));
    fireEvent.click(filters.getByRole('button', { name: 'Faltan' }));
    expect(useCampaignFollowUp).toHaveBeenLastCalledWith('INSTITUTIONAL', 'c1', {
      state: 'missing',
      page: 1,
      pageSize: 20,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Exportar Excel' }));
    await waitFor(() =>
      expect(downloadFollowUpXlsx).toHaveBeenCalledWith('INSTITUTIONAL', 'c1', 'missing'),
    );
  });

  it('apaga Exportar Excel cuando no hay estudiantes, para no bajar un archivo vacío', () => {
    useCampaign.mockReturnValue({
      data: buildCampaign(),
      isPending: false,
      isError: false,
      error: null,
    });
    useCampaignFollowUp.mockReturnValue({
      data: { ...followUp, students: { ...followUp.students, items: [], total: 0 } },
      isError: false,
      error: null,
    });
    render(
      <MemoryRouter initialEntries={['/c/c1']}>
        <Routes>
          <Route path="/c/:id" element={<CampaignDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    const exportButton = screen.getByRole('button', {
      name: 'Exportar Excel',
    }) as HTMLButtonElement;
    expect(exportButton.disabled).toBe(true);
  });

  it('la nota de Graduados se oculta y no vuelve a salir', () => {
    const graduates = buildCampaign({ isSystemCampaign: true, endsAt: null });
    renderPage(graduates);
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar aviso' }));
    expect(screen.queryByText(/No se reabre ni se extiende/)).toBeNull();
    cleanup();
    renderPage(graduates);
    expect(screen.queryByText(/No se reabre ni se extiende/)).toBeNull();
  });

  it('una cerrada explica qué pasa al reabrirla; un borrador no se puede extender', () => {
    renderPage(buildCampaign({ status: 'CLOSED' }));
    expect(screen.getByText(/tope de 20 campañas abiertas/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar aviso' }));
    expect(screen.queryByText(/tope de 20 campañas abiertas/)).toBeNull();
    cleanup();
    renderPage(buildCampaign({ status: 'DRAFT' }));
    expect(screen.queryByRole('button', { name: 'Reabrir o extender' })).toBeNull();
  });

  it('finaliza una campaña activa después de confirmar', async () => {
    updateCampaign.mockResolvedValue(undefined);
    renderPage(buildCampaign());
    fireEvent.click(screen.getByRole('button', { name: 'Finalizar campaña' }));
    expect(updateCampaign).not.toHaveBeenCalled();
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.click(dialog.getByRole('button', { name: 'Finalizar campaña' }));
    await waitFor(() => expect(updateCampaign).toHaveBeenCalledWith([{ status: 'CLOSED' }]));
  });

  it.each([{ status: 'CLOSED' }, { status: 'DRAFT' }, { isSystemCampaign: true }] as const)(
    'no ofrece finalizar con %o',
    (overrides) => {
      renderPage(buildCampaign(overrides));
      expect(screen.queryByRole('button', { name: 'Finalizar campaña' })).toBeNull();
    },
  );

  it('la distrital muestra la institución de cada estudiante', () => {
    renderPage(
      {
        ...buildCampaign({ origin: 'DISTRICT' }),
        scope: 'ALL',
        scopeLocalityIds: [],
        scopeTenantIds: [],
      } as CampaignDetail,
      <DistrictCampaignDetailPage />,
    );
    expect(screen.getAllByText('Colegio El Prado').length).toBeGreaterThan(0);
    expect(screen.getByText('Todas las instituciones')).toBeDefined();
  });

  function renderFailed(error: Error) {
    useCampaign.mockReturnValue({ isPending: false, isError: true, error, refetch: vi.fn() });
    render(
      <MemoryRouter>
        <CampaignDetailPage />
      </MemoryRouter>,
    );
  }

  // 400 es lo que responde la API cuando el id del enlace está mal escrito.
  it.each([404, 400])('con un %i dice que no existe, sin reintento ni toast', (status) => {
    renderFailed(
      new ApiError(status, {
        statusCode: status,
        code: 'NOT_FOUND',
        message: 'No encontramos esa campaña.',
        correlationId: 'x',
      }),
    );
    expect(screen.getByText('No encontramos esta campaña')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Campañas' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('si falla la red pide revisar la conexión y deja reintentar', () => {
    renderFailed(new TypeError('Failed to fetch'));
    expect(screen.getByText('No pudimos cargar la campaña')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeDefined();
    expect(toast.error).toHaveBeenCalled();
  });

  it('en modo soporte no exporta ni edita', () => {
    setSupportAccess({
      tenantId: 't1',
      tenantName: 'Colegio',
      expiresAt: '2027-01-05T15:30:00.000Z',
    });
    useCampaign.mockReturnValue({ data: buildCampaign(), isPending: false, isError: false });
    useCampaignFollowUp.mockReturnValue({ data: followUp, isError: false, error: null });
    render(
      <MemoryRouter initialEntries={['/admin/campaigns/c1']}>
        <CampaignDetailPage />
      </MemoryRouter>,
    );
    expect(screen.getAllByText(/Ariza/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Exportar Excel' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Editar' })).toBeNull();
    expect(screen.getByText(/no está disponible en modo soporte/)).toBeDefined();
    setSupportAccess(null);
  });
});
