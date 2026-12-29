import { ErrorCode, type IndicatorsQuery, type SchoolIndicators } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildSchoolIndicators } from '@/features/indicators/testing';
import { ApiError } from '@/lib/api/client';
import { DashboardPage } from './DashboardPage';

const useSchoolIndicators = vi.fn<(query: IndicatorsQuery) => unknown>();
const downloadSchoolXlsx = vi.fn<(query: IndicatorsQuery) => Promise<void>>();
vi.mock('@/features/indicators/api', () => ({
  useSchoolIndicators: (query: IndicatorsQuery) => useSchoolIndicators(query),
  downloadSchoolXlsx: (query: IndicatorsQuery) => downloadSchoolXlsx(query),
}));
vi.mock('@/features/campaigns/api', () => ({
  useCampaigns: () => ({ data: [{ id: 'g1', isSystemCampaign: true }] }),
}));
vi.mock('@/lib/auth/session', () => ({
  useSession: () => ({ user: { tenantName: 'Colegio El Prado' } }),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

function renderPage(data?: SchoolIndicators, state: object = {}) {
  useSchoolIndicators.mockReturnValue({ data, isPending: false, error: null, ...state });
  render(
    <MemoryRouter initialEntries={['/admin/dashboard']}>
      <DashboardPage />
    </MemoryRouter>,
  );
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T15:00:00.000Z') });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('muestra las tarjetas y el semáforo con texto, no solo con color', () => {
    renderPage(buildSchoolIndicators());
    expect(screen.getByText('310 son egresados')).toBeDefined();
    expect(screen.getByText('843 de 1.240')).toBeDefined();
    expect(screen.getByText('85 de 120, faltan 35')).toBeDefined();
    expect(screen.getByText('1 distrital · 0 institucionales')).toBeDefined();
    expect(screen.getAllByText('Desactualizado').length).toBeGreaterThan(0);
    expect(screen.queryByText(/hace \d+ días/)).toBeNull();
  });

  it('cambiar el periodo cambia la consulta y el Excel usa el mismo rango', async () => {
    downloadSchoolXlsx.mockResolvedValue(undefined);
    renderPage(buildSchoolIndicators());
    expect(useSchoolIndicators).toHaveBeenLastCalledWith({ from: '2026-09-24', to: '2026-12-22' });
    fireEvent.click(screen.getByRole('button', { name: '30 días' }));
    const range = { from: '2026-11-23', to: '2026-12-22' };
    expect(useSchoolIndicators).toHaveBeenLastCalledWith(range);
    fireEvent.click(screen.getByRole('button', { name: 'Exportar a Excel' }));
    expect(downloadSchoolXlsx).toHaveBeenCalledWith(range);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Exportar a Excel' })).toHaveProperty(
        'disabled',
        false,
      ),
    );
  });

  it('si el Excel falla muestra el mensaje de la API', async () => {
    downloadSchoolXlsx.mockRejectedValue(
      new ApiError(429, {
        statusCode: 429,
        code: ErrorCode.RATE_LIMITED,
        message: 'Espera un momento.',
        correlationId: 'x',
      }),
    );
    renderPage(buildSchoolIndicators());
    fireEvent.click(screen.getByRole('button', { name: 'Exportar a Excel' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Espera un momento.'));
  });

  it('avisa cuando el corte está atrasado', () => {
    renderPage(buildSchoolIndicators({ lastMetricDate: '2026-12-20' }));
    expect(screen.getByText(/hace 2 días/)).toBeDefined();
  });

  it('sin cortes muestra el estado vacío y no ofrece exportar', () => {
    renderPage(buildSchoolIndicators({ lastMetricDate: null }));
    expect(screen.getByText('Todavía no hay indicadores')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Exportar a Excel' })).toBeNull();
    // Desde aquí también se puede mirar un periodo más largo.
    expect(screen.getByRole('button', { name: '1 año' })).toBeDefined();
  });

  it('enlaza las institucionales y el seguimiento de Graduados, pero no las distritales', () => {
    renderPage(buildSchoolIndicators());
    expect(screen.getByRole('link', { name: 'Jornada de egresados' }).getAttribute('href')).toBe(
      '/admin/campaigns/c1',
    );
    expect(screen.queryByRole('link', { name: 'Actualiza tus datos 2027' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Ver quiénes faltan' }).getAttribute('href')).toBe(
      '/admin/campaigns/g1',
    );
  });

  it('filtra la ocupación por año de grado', async () => {
    renderPage(buildSchoolIndicators());
    expect(screen.getByText('310 egresados · 62 % respondió')).toBeDefined();
    fireEvent.click(screen.getByRole('combobox', { name: 'Año de grado' }));
    const option = await screen.findByRole('option', { name: '2025' });
    // El Select solo acepta el clic si el puntero empezó sobre la opción.
    fireEvent.pointerDown(option);
    fireEvent.click(option);
    expect(await screen.findByText('20 egresados · 50 % respondió')).toBeDefined();
  });

  it('muestra el error con la opción de reintentar', () => {
    const refetch = vi.fn();
    renderPage(undefined, { error: new Error('red'), refetch });
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(refetch).toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
  });
});
