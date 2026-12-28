import type { PageResult, TenantSummary } from '@nexoedu/shared';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantListParams } from '@/features/tenants/types';
import { SchoolsPage } from './SchoolsPage';

// Simulamos los hooks de datos: la pantalla solo debe pintar lo que llega y
// pasar los filtros correctos.
const useTenants = vi.fn<(params: TenantListParams) => unknown>();
vi.mock('@/features/tenants/api', () => ({
  useTenants: (params: TenantListParams) => useTenants(params),
}));
vi.mock('@/features/catalogs/api', () => ({
  useCatalogs: () => ({
    data: {
      localities: [
        { id: 1, code: 'L1', name: 'Localidad Uno' },
        { id: 2, code: 'L2', name: 'Localidad Dos' },
      ],
    },
  }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function tenant(n: number, status: TenantSummary['status']): TenantSummary {
  return {
    id: `id-${n}`,
    name: `Colegio Demo ${n}`,
    daneCode: `10800100000${n}`,
    status,
    locality: { id: 1, name: 'Localidad Uno' },
    createdAt: '2026-12-01T15:00:00.000Z',
    logoUrl: null,
  };
}

function loaded(items: TenantSummary[], total = items.length) {
  const data: PageResult<TenantSummary> = { items, total, page: 1, pageSize: 20 };
  return { isPending: false, isError: false, error: null, data };
}

// Muestra la URL actual para comprobar que los filtros quedan en ella.
function CurrentSearch() {
  return <output aria-label="url">{useLocation().search}</output>;
}

function renderPage(url = '/superadmin/schools') {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/superadmin/schools"
          element={
            <>
              <SchoolsPage />
              <CurrentSearch />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

const lastParams = () => useTenants.mock.lastCall?.[0];

describe('SchoolsPage', () => {
  beforeEach(() => {
    useTenants.mockReset();
    useTenants.mockReturnValue(loaded([tenant(1, 'ACTIVE'), tenant(2, 'ERROR')], 45));
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('muestra los colegios con su estado, enlace al detalle y paginación', () => {
    renderPage();

    const link = screen.getByRole('link', { name: 'Ver Colegio Demo 1' });
    expect(link.getAttribute('href')).toBe('/superadmin/schools/id-1');
    const nameLink = screen.getByRole('link', { name: 'Colegio Demo 1' });
    expect(nameLink.getAttribute('href')).toBe('/superadmin/schools/id-1');
    expect(screen.getByText('Con error', { selector: 'span' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Página 3' })).toBeDefined();
    expect(screen.getAllByRole('button', { name: /Registrar colegio/ })).toHaveLength(1);
  });

  it('muestra el escudo del colegio que ya subió su logo', () => {
    const withLogo = { ...tenant(1, 'ACTIVE'), logoUrl: '/api/files/escudo.webp' };
    useTenants.mockReturnValue(loaded([withLogo, tenant(2, 'ACTIVE')]));
    renderPage();

    const images = document.querySelectorAll('img');
    expect(images).toHaveLength(1);
    expect(images[0]?.getAttribute('src')).toBe('/api/files/escudo.webp');
  });

  it('en el celular muestra una tarjeta por colegio y no la tabla', () => {
    // Ancho de celular: la tabla no cabe y la lista pasa a tarjetas.
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    renderPage();

    expect(screen.queryByRole('table')).toBeNull();
    const list = screen.getByRole('list', { name: 'Colegios' });
    expect(within(list).getByRole('heading', { name: 'Colegio Demo 1' })).toBeDefined();
    expect(within(list).getByText('DANE 108001000001')).toBeDefined();
    expect(
      within(list).getByRole('link', { name: 'Ver Colegio Demo 1' }).getAttribute('href'),
    ).toBe('/superadmin/schools/id-1');
    expect(screen.queryByRole('button', { name: /^Vista:/ })).toBeNull();
    vi.unstubAllGlobals();
  });

  it('en escritorio deja pasar de la tabla a las tarjetas desde el menú de vista', async () => {
    renderPage();
    expect(screen.getByRole('table')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Vista: Tabla' }));
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Tarjetas' }));

    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('list', { name: 'Colegios' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Vista: Tarjetas' })).toBeDefined();
  });

  it('lee los filtros de la URL', () => {
    renderPage('/superadmin/schools?status=ERROR&localityId=2&page=2&search=demo');

    expect(lastParams()).toEqual({
      page: 2,
      pageSize: 20,
      status: 'ERROR',
      localityId: 2,
      search: 'demo',
    });
  });

  it('al cambiar un filtro lo pone en la URL y vuelve a la página 1', () => {
    renderPage('/superadmin/schools?page=3');

    fireEvent.click(screen.getByLabelText('Estado'));
    const activeOption = screen.getByRole('option', { name: 'Activo' });
    fireEvent.pointerDown(activeOption);
    fireEvent.click(activeOption);

    expect(screen.getByLabelText('url').textContent).toBe('?status=ACTIVE');
    expect(lastParams()).toMatchObject({ page: 1, status: 'ACTIVE' });
  });

  it('busca 300 ms después de que la persona deja de escribir', () => {
    // Relojes falsos: así la prueba no depende de lo rápido que corra la máquina.
    vi.useFakeTimers();
    renderPage();

    fireEvent.change(screen.getByLabelText('Buscar por nombre o código DANE'), {
      target: { value: 'prado' },
    });
    act(() => vi.advanceTimersByTime(299));
    expect(lastParams()?.search).toBeUndefined();

    act(() => vi.advanceTimersByTime(1));
    expect(lastParams()?.search).toBe('prado');
    expect(screen.getByLabelText('url').textContent).toBe('?search=prado');
  });

  it('distingue "no hay colegios" de "ningún colegio coincide"', () => {
    useTenants.mockReturnValue(loaded([]));
    renderPage();
    expect(screen.getByText('Aún no hay colegios')).toBeDefined();
    cleanup();

    renderPage('/superadmin/schools?status=INACTIVE');
    expect(screen.getByText('Ningún colegio coincide')).toBeDefined();
  });

  it('muestra el cargando mientras llega la lista', () => {
    useTenants.mockReturnValue({ isPending: true, isError: false, error: null, data: undefined });
    renderPage();
    expect(screen.getByLabelText('Cargando colegios')).toBeDefined();
  });
});
