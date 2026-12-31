import type { AuditLogItem } from '@nexoedu/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuditPage } from './AuditPage';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const TENANT = '11111111-2222-4333-8444-555555555555';

const row: AuditLogItem = {
  id: 'a1',
  createdAt: '2026-12-22T03:05:09.000Z',
  action: 'STUDENT_UPDATED',
  actorUserId: 'u1',
  actorEmail: 'ana@demo.test',
  actorRole: 'INSTITUTION_ADMIN',
  tenantId: TENANT,
  tenantName: 'Colegio Demo',
  entityType: 'student',
  entityId: 's1',
  accessMode: 'NORMAL',
  ip: '10.0.0.7',
  correlationId: 'corr-123',
  metadata: null,
};

function mockApi(items: AuditLogItem[], total = items.length, status = 200) {
  const fetchMock = vi.fn<typeof fetch>((input) => {
    const url = String(input);
    const body = url.includes('/tenants')
      ? { items: [{ id: TENANT, name: 'Colegio Demo' }], total: 1, page: 1, pageSize: 100 }
      : { items, total, page: 1, pageSize: 20 };
    const audit = url.includes('/audit-logs');
    return Promise.resolve(new Response(JSON.stringify(body), { status: audit ? status : 200 }));
  });
  vi.stubGlobal('fetch', fetchMock);
  return () => fetchMock.mock.calls.map(([url]) => String(url)).filter((u) => u.includes('audit'));
}

function CurrentSearch() {
  return <output aria-label="url">{useLocation().search}</output>;
}

function renderPage(search = '') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/superadmin/audit${search}`]}>
        <AuditPage />
        <CurrentSearch />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const currentUrl = () => screen.getByLabelText('url').textContent;

describe('AuditPage', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('cada fila muestra usuario, rol, acción, institución, fecha de Bogotá, IP e id de petición', async () => {
    mockApi([row]);
    renderPage();

    const table = within(await screen.findByRole('table'));
    for (const text of [
      'ana@demo.test',
      'Administrador de institución',
      'Estudiante actualizado',
      'Colegio Demo',
      '21/12/2026',
      '10.0.0.7',
      'corr-123',
    ]) {
      expect(table.getByText(text)).toBeDefined();
    }
  });

  it('manda a la API los filtros de la URL y la página', async () => {
    const calls = mockApi([row], 45);
    renderPage(`?tenantId=${TENANT}&action=STUDENT_UPDATED&from=2026-12-01&to=2026-12-31`);
    await screen.findByRole('table');
    expect(calls()[0]).toContain(
      `/audit-logs?page=1&pageSize=20&tenantId=${TENANT}&action=STUDENT_UPDATED&from=2026-12-01&to=2026-12-31`,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Página 2' }));
    await waitFor(() => expect(calls().at(-1)).toContain('page=2'));
  });

  it('elegir una acción filtra y vuelve a la página 1', async () => {
    mockApi([row]);
    renderPage('?page=3');
    await screen.findByRole('table');

    fireEvent.click(screen.getByLabelText('Acción'));
    const option = screen.getByRole('option', { name: 'Inicio de sesión fallido' });
    fireEvent.pointerDown(option);
    fireEvent.click(option);
    expect(currentUrl()).toBe('?action=AUTH_LOGIN_FAILED');
  });

  it('no filtra con un año a medio escribir', async () => {
    mockApi([row]);
    renderPage();
    const from = await screen.findByLabelText('Desde');

    fireEvent.change(from, { target: { value: '0202-12-01' } });
    expect(currentUrl()).toBe('');
    fireEvent.change(from, { target: { value: '2026-12-01' } });
    expect(currentUrl()).toBe('?from=2026-12-01');
  });

  it('con las fechas al revés avisa y no consulta', async () => {
    const calls = mockApi([row]);
    renderPage('?from=2026-12-10&to=2026-12-01');

    expect(await screen.findByText('Debe ser anterior o igual a «Hasta».')).toBeDefined();
    expect(calls()).toHaveLength(0);
  });

  it('sin resultados permite limpiar los filtros', async () => {
    mockApi([]);
    renderPage('?from=2026-12-10');

    fireEvent.click(await screen.findByRole('button', { name: 'Limpiar filtros' }));
    expect(currentUrl()).toBe('');
    expect(screen.getByLabelText<HTMLInputElement>('Desde').value).toBe('');
    expect(await screen.findByText('Aún no hay registros')).toBeDefined();
  });

  it('si la API falla ofrece reintentar', async () => {
    mockApi([], 0, 500);
    renderPage();
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeDefined();
  });
});
