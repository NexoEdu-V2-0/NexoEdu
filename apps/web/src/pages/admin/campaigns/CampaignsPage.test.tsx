import type { CampaignDetail, CampaignOrigin } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useMutation } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CampaignListFilters, CampaignPage } from '@/features/campaigns/campaigns.rules';
import { buildCampaign } from '@/features/campaigns/testing';
import { ApiError } from '@/lib/api/client';
import { DistrictCampaignsPage } from '@/pages/superadmin/campaigns/DistrictCampaignsPage';
import { CampaignsPage } from './CampaignsPage';

const useCampaigns = vi.fn<(origin: CampaignOrigin, filters: CampaignListFilters) => unknown>();
const mutateAsync = vi.fn();
const remind = vi.fn();
vi.mock('@/features/campaigns/api', () => ({
  useCampaigns: (origin: CampaignOrigin, filters: CampaignListFilters) =>
    useCampaigns(origin, filters),
  useUpdateCampaign: () => ({ mutateAsync, isPending: false }),
  useCampaignFollowUp: () => ({
    data: { eligible: 38, enrolled: 4, updated: 21, missing: 17, percentUpdated: 55.3 },
  }),
  useRemindCampaign: () => useMutation({ mutationFn: () => remind() as Promise<unknown> }),
}));
vi.mock('@/features/catalogs/api', () => ({
  useCatalogs: () => ({ data: { localities: [{ id: 1, name: 'Riomar' }] } }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function renderPage(
  campaigns: CampaignDetail[],
  page = <CampaignsPage />,
  extra: Partial<CampaignPage> = {},
) {
  const data = { items: campaigns, total: campaigns.length, page: 1, pageSize: 20, ...extra };
  useCampaigns.mockReturnValue({ data, isPending: false, isError: false });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>{page}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const graduates = buildCampaign({ id: 'g', title: 'Graduados', isSystemCampaign: true });
const closed = buildCampaign({ id: 'c2', title: 'Cerrada en 2025', status: 'CLOSED' });

describe('CampaignsPage', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('muestra el tope y las tarjetas con enlace al seguimiento', () => {
    renderPage([buildCampaign(), closed], undefined, { openCount: 1 });
    expect(screen.getByText('1 de 20')).toBeDefined();
    expect(
      screen
        .getByRole('link', { name: 'Ver seguimiento de Actualiza tus datos' })
        .getAttribute('href'),
    ).toBe('/admin/campaigns/c1');
  });

  it('busca en el servidor cuando la persona deja de escribir', async () => {
    renderPage([buildCampaign(), closed]);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: ' cerrada ' } });
    await waitFor(() =>
      expect(useCampaigns).toHaveBeenLastCalledWith(
        'INSTITUTIONAL',
        expect.objectContaining({ search: 'cerrada', page: 1 }),
      ),
    );
  });

  it('pide la página elegida', () => {
    renderPage([buildCampaign()], undefined, { total: 65 });
    fireEvent.click(screen.getByRole('button', { name: 'Página 3' }));
    expect(useCampaigns).toHaveBeenLastCalledWith(
      'INSTITUTIONAL',
      expect.objectContaining({ page: 3, pageSize: 20 }),
    );
  });

  it('reabre una cerrada con el cierre al final del día de Bogotá', async () => {
    mutateAsync.mockResolvedValue(undefined);
    renderPage([closed]);
    fireEvent.click(screen.getByRole('button', { name: 'Reabrir o extender Cerrada en 2025' }));
    const submit = await screen.findByRole('button', { name: 'Reabrir campaña' });

    fireEvent.click(submit);
    expect(screen.getByText('Elige una fecha posterior a hoy.')).toBeDefined();
    expect(mutateAsync).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Nueva fecha de cierre/), {
      target: { value: '2099-03-15' },
    });
    fireEvent.click(submit);
    expect(mutateAsync).toHaveBeenCalledWith([{ endsAt: '2099-03-16T04:59:59.000Z' }]);
  });

  it('Graduados va fija arriba, fuera del tope, y envía el recordatorio', async () => {
    remind.mockResolvedValue({ notified: 15, emailsQueued: 15, skippedPendingActivation: 2 });
    renderPage([], undefined, { openCount: 0, systemCampaign: graduates });
    expect(screen.getByText('0 de 20')).toBeDefined();
    expect(screen.getByText('21 de 38 actualizaron sus datos')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Enviar recordatorio' }));
    expect(await screen.findByText(/a los 17 estudiantes de grado 11/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar recordatorio' }));
    await waitFor(() => expect(remind).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('si ya se envió un recordatorio, dice cuándo se puede enviar el próximo', async () => {
    remind.mockRejectedValue(
      new ApiError(409, {
        statusCode: 409,
        code: 'REMINDER_TOO_SOON',
        message: 'Espera 24 horas.',
        correlationId: 'x',
        details: { nextAllowedAt: '2026-12-22T20:30:00.000Z' },
      }),
    );
    renderPage([], undefined, { systemCampaign: graduates });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar recordatorio' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar recordatorio' }));
    expect(await screen.findByText(/Podrás enviar otro desde el/)).toBeDefined();
  });

  it('la distrital muestra el alcance y no el tope', () => {
    const district = {
      ...buildCampaign({ origin: 'DISTRICT' }),
      scope: 'LOCALITIES',
      scopeLocalityIds: [1],
      scopeTenantIds: [],
    } as CampaignDetail;
    renderPage([district], <DistrictCampaignsPage />);
    expect(useCampaigns).toHaveBeenCalledWith('DISTRICT', expect.anything());
    expect(screen.getByText('Riomar')).toBeDefined();
    expect(screen.queryByText('Campañas abiertas')).toBeNull();
  });

  it('muestra el vacío y el error con reintento', () => {
    renderPage([]);
    expect(screen.getByText('Aún no hay campañas')).toBeDefined();
    cleanup();
    const refetch = vi.fn();
    useCampaigns.mockReturnValue({ isPending: false, isError: true, refetch });
    render(
      <MemoryRouter>
        <CampaignsPage />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(refetch).toHaveBeenCalled();
  });
});
