import type { DistrictIndicators, DistrictIndicatorsQuery } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCampaign } from '@/features/campaigns/testing';
import { buildDistrictIndicators, buildSchoolRow } from '@/features/indicators/district.testing';
import { DistrictDashboardPage } from './DistrictDashboardPage';

const useDistrictIndicators = vi.fn<(query: DistrictIndicatorsQuery) => unknown>();
const downloadDistrictXlsx = vi.fn<(query: DistrictIndicatorsQuery) => Promise<void>>();
const recalculate = vi.fn();
vi.mock('@/features/indicators/api', () => ({
  useRecalculateIndicators: () => ({ mutate: recalculate, isPending: false }),
  useDistrictIndicators: (query: DistrictIndicatorsQuery) => useDistrictIndicators(query),
  downloadDistrictXlsx: (query: DistrictIndicatorsQuery) => downloadDistrictXlsx(query),
}));
vi.mock('@/features/campaigns/api', () => ({
  useCampaigns: () => ({
    data: [
      buildCampaign({ id: 'd1', title: 'Actualiza tus datos 2027' }),
      buildCampaign({ id: 'd2', title: 'En borrador', status: 'DRAFT' }),
    ],
  }),
}));
vi.mock('@/features/catalogs/api', () => ({
  useCatalogs: () => ({
    data: {
      localities: [{ id: 5, name: 'Riomar' }],
      neighborhoods: [{ id: 11, localityId: 5, name: 'Villa Country', code: 'villa-country' }],
    },
  }),
}));
// Sin mapa la tarjeta muestra la tabla; el mapa tiene sus propias pruebas.
vi.mock('@/features/indicators/neighborhood-shapes', () => ({
  useNeighborhoodShapes: () => ({ data: undefined, isError: true }),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

function renderPage(data?: DistrictIndicators, url = '/superadmin/dashboard') {
  useDistrictIndicators.mockReturnValue({ data, isPending: false, isError: !data, error: null });
  render(
    <MemoryRouter initialEntries={[url]}>
      <DistrictDashboardPage />
    </MemoryRouter>,
  );
}

async function choose(label: string, name: string) {
  fireEvent.click(screen.getByRole('combobox', { name: label }));
  const option = await screen.findByRole('option', { name });
  // El Select solo acepta el clic si el puntero empezó sobre la opción.
  fireEvent.pointerDown(option);
  fireEvent.click(option);
}

describe('DistrictDashboardPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T15:00:00.000Z') });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('muestra los totales y oculta los conteos pequeños con su porcentaje', () => {
    renderPage(buildDistrictIndicators());
    expect(screen.getByText('112.400 de 184.300')).toBeDefined();
    const school = screen.getByRole('row', { name: /IED Nocturna/ });
    expect(within(school).getByText('menos de 5')).toBeDefined();
    expect(within(school).getAllByText('—').length).toBeGreaterThan(0);
    const barrio = screen.getByRole('row', { name: /Villa Country/ });
    expect(within(barrio).getByText('menos de 5')).toBeDefined();
  });

  it('los filtros cambian la consulta y el Excel usa los mismos', async () => {
    downloadDistrictXlsx.mockResolvedValue(undefined);
    renderPage(buildDistrictIndicators());
    await choose('Localidad', 'Riomar');
    await choose('Campaña distrital', 'Actualiza tus datos 2027');
    const query = { from: '2026-09-24', to: '2026-12-22', localityId: 5, campaignId: 'd1' };
    expect(useDistrictIndicators).toHaveBeenLastCalledWith(query);
    fireEvent.click(screen.getByRole('button', { name: 'Exportar a Excel' }));
    expect(downloadDistrictXlsx).toHaveBeenCalledWith(query);
    expect(await screen.findByRole('button', { name: 'Exportar a Excel' })).toBeDefined();
  });

  it('no ofrece las campañas en borrador', async () => {
    renderPage(buildDistrictIndicators());
    fireEvent.click(screen.getByRole('combobox', { name: 'Campaña distrital' }));
    await screen.findByRole('option', { name: 'Actualiza tus datos 2027' });
    expect(screen.queryByRole('option', { name: 'En borrador' })).toBeNull();
  });

  it('con una localidad elegida quita los desgloses que la API manda vacíos', () => {
    renderPage(buildDistrictIndicators({ localityId: 5 }));
    expect(screen.queryByText('Por localidad')).toBeNull();
    expect(screen.queryByText('Ocupación de egresados por localidad')).toBeNull();
  });

  it('con una campaña elegida muestra su participación total y por colegio', () => {
    const latest = { eligible: 200, enrolled: 150, updated: 104 };
    renderPage(
      buildDistrictIndicators({
        campaignId: 'd1',
        campaigns: [
          {
            campaignId: 'd1',
            origin: 'DISTRICT',
            title: 'Actualiza tus datos 2027',
            endsAt: '2027-02-01T04:59:59.000Z',
            active: true,
            lastMetricDate: '2026-12-22',
            latest,
            series: [],
          },
        ],
        schools: [buildSchoolRow({ campaign: { eligible: 100, enrolled: 40, updated: 37 } })],
      }),
    );
    expect(screen.getByText('52 % del distrito actualizó (104 de 200)')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Ordenar por participación' })).toBeDefined();
    expect(screen.getByText('37 %')).toBeDefined();
  });

  it('deja actualizar los indicadores incluso si todavía no hay cortes', () => {
    renderPage(buildDistrictIndicators({ lastMetricDate: null }));
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    expect(recalculate).toHaveBeenCalledOnce();
  });

  it('sin cortes muestra el estado vacío, y con error permite reintentar', () => {
    renderPage(buildDistrictIndicators({ lastMetricDate: null }));
    expect(screen.getByText('Todavía no hay indicadores')).toBeDefined();
    expect(screen.getByRole('button', { name: '1 año' })).toBeDefined();
    cleanup();
    renderPage(undefined);
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeDefined();
  });
});
