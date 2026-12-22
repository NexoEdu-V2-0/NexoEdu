import type { CampaignDetail, CampaignOrigin } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCampaign } from '@/features/campaigns/testing';
import { DistrictCampaignsPage } from '@/pages/superadmin/campaigns/DistrictCampaignsPage';
import { CampaignsPage } from './CampaignsPage';

const useCampaigns = vi.fn<(origin: CampaignOrigin) => unknown>();
const mutateAsync = vi.fn();
vi.mock('@/features/campaigns/api', () => ({
  useCampaigns: (origin: CampaignOrigin) => useCampaigns(origin),
  useUpdateCampaign: () => ({ mutateAsync, isPending: false }),
}));
vi.mock('@/features/catalogs/api', () => ({
  useCatalogs: () => ({ data: { localities: [{ id: 1, name: 'Riomar' }] } }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function renderPage(campaigns: CampaignDetail[], page = <CampaignsPage />) {
  useCampaigns.mockReturnValue({ data: campaigns, isPending: false, isError: false });
  render(<MemoryRouter>{page}</MemoryRouter>);
}

const closed = buildCampaign({ id: 'c2', title: 'Cerrada en 2025', status: 'CLOSED' });

describe('CampaignsPage', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('muestra el tope y las tarjetas con enlace al seguimiento', () => {
    renderPage([buildCampaign(), closed]);
    expect(screen.getByText('1 de 20')).toBeDefined();
    expect(
      screen
        .getByRole('link', { name: 'Ver seguimiento de Actualiza tus datos' })
        .getAttribute('href'),
    ).toBe('/admin/campaigns/c1');
  });

  it('filtra por título sin volver a pedir datos', () => {
    renderPage([buildCampaign(), closed]);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'cerrada' } });
    expect(screen.queryByText('Actualiza tus datos')).toBeNull();
    expect(screen.getByText('Cerrada en 2025')).toBeDefined();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } });
    expect(screen.getByText('No hay campañas con esos filtros')).toBeDefined();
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

  it('la distrital muestra el alcance y no el tope', () => {
    const district = {
      ...buildCampaign({ origin: 'DISTRICT' }),
      scope: 'LOCALITIES',
      scopeLocalityIds: [1],
      scopeTenantIds: [],
    } as CampaignDetail;
    renderPage([district], <DistrictCampaignsPage />);
    expect(useCampaigns).toHaveBeenCalledWith('DISTRICT');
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
