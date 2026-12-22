import type { ImportBatchSummary, ListImportsQuery, PageResult } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportsPage } from './ImportsPage';

const useImports = vi.fn<(params: ListImportsQuery) => unknown>();
vi.mock('@/features/imports/api', () => ({
  useImports: (params: ListImportsQuery) => useImports(params),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function batch(overrides: Partial<ImportBatchSummary> = {}): ImportBatchSummary {
  return {
    id: 'b1',
    fileName: 'estudiantes_grado11.xlsx',
    status: 'INVALID',
    totalRows: 120,
    errorCount: 4,
    newCount: 0,
    updateCount: 0,
    importedCount: 0,
    invitationsPending: null,
    uploadedByUserId: 'u1',
    createdAt: '2026-12-14T15:21:00.000Z',
    finishedAt: null,
    ...overrides,
  };
}

function page(items: ImportBatchSummary[], total = items.length): unknown {
  const data: PageResult<ImportBatchSummary> = { items, total, page: 1, pageSize: 20 };
  return { isPending: false, isError: false, error: null, data, refetch: vi.fn() };
}

function renderPage(url = '/admin/imports') {
  render(
    <MemoryRouter initialEntries={[url]}>
      <ImportsPage />
    </MemoryRouter>,
  );
}

describe('ImportsPage', () => {
  beforeEach(() => {
    useImports.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('sin cargas muestra el estado vacío con "Nueva carga"', () => {
    useImports.mockReturnValue(page([]));
    renderPage();

    expect(screen.getByText('Sube tu primer archivo para agregar estudiantes.')).toBeTruthy();
    expect(screen.getByText('Aún no has hecho cargas')).toBeTruthy();
    expect(screen.queryByText('Historial de cargas')).toBeNull();
  });

  it('muestra la última carga, el total y el detalle de cada una', () => {
    useImports.mockReturnValue(page([batch()], 118));
    renderPage();

    expect(screen.getByText('118 cargas')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver errores' }).getAttribute('href')).toBe(
      '/admin/imports/b1',
    );
    expect(screen.getByText('118 resultados')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Página 6' })).toBeDefined();
    expect(
      screen.getAllByRole('link', { name: 'Ver detalle de estudiantes_grado11.xlsx' }).length,
    ).toBeGreaterThan(0);
  });

  it('sin filtros pide solo página y tamaño (lo que acepta la API hoy)', () => {
    useImports.mockReturnValue(page([batch()]));
    renderPage();

    expect(useImports).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
  });

  it('con filtros sin resultados deja limpiarlos', () => {
    useImports.mockImplementation((params) => (params.status ? page([]) : page([batch()], 118)));
    renderPage('/admin/imports?status=FAILED');

    expect(screen.getByText('0 resultados')).toBeTruthy();
    expect(screen.getByText('No encontramos cargas con esos filtros')).toBeTruthy();
    useImports.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(useImports).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
  });
});
