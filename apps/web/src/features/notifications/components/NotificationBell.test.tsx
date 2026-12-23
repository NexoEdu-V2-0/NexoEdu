import type { NotificationItem } from '@nexoedu/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { toast } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotificationBell } from './NotificationBell';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const notification = (id: string, extra: Partial<NotificationItem> = {}): NotificationItem => ({
  id,
  type: 'CAMPAIGN_REMINDER',
  title: `Aviso ${id}`,
  body: 'Entra a Mis campañas para actualizar tus datos.',
  link: '/student/campaigns',
  readAt: null,
  createdAt: '2026-12-14T15:00:00.000Z',
  ...extra,
});

/** API simulada con estado: marcar una como leída baja el contador, como la real. */
function mockApi(initial: NotificationItem[]) {
  const api = { items: initial, listStatus: 200, countStatus: 200, reads: [] as string[] };
  const reply = (body: unknown, status = 200) =>
    Promise.resolve(new Response(status === 204 ? null : JSON.stringify(body), { status }));
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((input) => {
      const url = new URL(String(input), 'http://web.test');
      const read = /\/notifications\/(.+)\/read$/.exec(url.pathname)?.[1];
      if (read) {
        api.reads.push(read);
        api.items = api.items.map((item) =>
          item.id === read ? { ...item, readAt: '2026-12-22T15:00:00.000Z' } : item,
        );
        return reply(null, 204);
      }
      if (url.pathname.endsWith('/unread-count')) {
        const count = api.items.filter(({ readAt }) => readAt === null).length;
        return reply({ count }, api.countStatus);
      }
      const page = Number(url.searchParams.get('page'));
      const pageSize = Number(url.searchParams.get('pageSize'));
      const items = api.items.slice((page - 1) * pageSize, page * pageSize);
      return reply({ items, total: api.items.length, page, pageSize }, api.listStatus);
    }),
  );
  return api;
}

function CurrentPath() {
  return <output aria-label="ruta">{useLocation().pathname}</output>;
}

function renderBell() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/inicio']}>
        <NotificationBell />
        <CurrentPath />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const bell = () => screen.getByRole('button', { name: /^Notificaciones/ });
async function openPanel() {
  fireEvent.click(bell());
  return within(await screen.findByRole('dialog', { name: 'Notificaciones' }));
}

describe('NotificationBell', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.mocked(toast.error).mockClear();
  });

  it('dice cuántas hay sin leer y no pide la lista hasta abrirla', async () => {
    mockApi([notification('a'), notification('b'), notification('c', { readAt: '2026-12-15' })]);
    renderBell();

    await screen.findByRole('button', { name: 'Notificaciones, 2 sin leer' });
    expect(screen.getByTestId('unread-dot')).toBeDefined();
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);

    const panel = await openPanel();
    expect(panel.getByText('2 sin leer')).toBeDefined();
    await panel.findByText('Aviso a');
    expect(panel.getAllByRole('listitem').length).toBe(3);
  });

  it('con enlace la marca como leída, baja el contador, cierra y lleva a su pantalla', async () => {
    const api = mockApi([notification('a'), notification('b')]);
    renderBell();
    const panel = await openPanel();

    fireEvent.click(await panel.findByRole('link', { name: /Aviso a/ }));

    expect(screen.getByLabelText('ruta').textContent).toBe('/student/campaigns');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await screen.findByRole('button', { name: 'Notificaciones, 1 sin leer' });
    expect(api.reads).toEqual(['a']);
  });

  it('sin enlace solo la marca y deja la lista abierta', async () => {
    const api = mockApi([notification('a', { link: null })]);
    renderBell();
    const panel = await openPanel();

    fireEvent.click(await panel.findByRole('button', { name: /Aviso a/ }));

    await waitFor(() => expect(panel.queryByText('Sin leer')).toBeNull());
    expect(panel.getByText('Aviso a')).toBeDefined();
    expect(screen.getByLabelText('ruta').textContent).toBe('/inicio');
    expect(api.reads).toEqual(['a']);
  });

  it('una ya leída no se vuelve a marcar', async () => {
    const api = mockApi([notification('a', { readAt: '2026-12-15T00:00:00.000Z' })]);
    renderBell();
    const panel = await openPanel();

    fireEvent.click(await panel.findByRole('link', { name: /Aviso a/ }));

    expect(screen.getByLabelText('ruta').textContent).toBe('/student/campaigns');
    expect(api.reads).toEqual([]);
  });

  it('carga de a 10 y avisa cuando no hay más', async () => {
    mockApi(Array.from({ length: 12 }, (_, index) => notification(String(index))));
    renderBell();
    const panel = await openPanel();
    await panel.findByText('Aviso 0');
    expect(panel.getAllByRole('listitem').length).toBe(10);

    fireEvent.click(panel.getByRole('button', { name: 'Cargar más' }));

    expect(await panel.findByText('No hay más notificaciones')).toBeDefined();
    expect(panel.getAllByRole('listitem').length).toBe(12);
  });

  it('sin notificaciones muestra el vacío y la campana sin punto', async () => {
    mockApi([]);
    renderBell();
    const panel = await openPanel();

    expect(await panel.findByText('No tienes notificaciones')).toBeDefined();
    expect(screen.queryByTestId('unread-dot')).toBeNull();
  });

  it('si falla la lista avisa y deja reintentar', async () => {
    const api = mockApi([notification('a')]);
    api.listStatus = 500;
    renderBell();
    const panel = await openPanel();

    expect(await panel.findByText('No pudimos cargar tus notificaciones.')).toBeDefined();
    expect(toast.error).toHaveBeenCalledTimes(1);

    api.listStatus = 200;
    fireEvent.click(panel.getByRole('button', { name: 'Reintentar' }));
    expect(await panel.findByText('Aviso a')).toBeDefined();
  });

  it('si falla el contador queda sin punto y no molesta con un aviso', async () => {
    const api = mockApi([notification('a')]);
    api.countStatus = 500;
    renderBell();

    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(bell().getAttribute('aria-label')).toBe('Notificaciones');
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('en el celular ocupa la pantalla, separa nuevas de anteriores y vuelve', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    mockApi([notification('a'), notification('b', { readAt: '2026-12-15T00:00:00.000Z' })]);
    renderBell();
    const panel = await openPanel();

    expect(await panel.findByRole('heading', { name: 'Nuevas' })).toBeDefined();
    expect(panel.getByRole('heading', { name: 'Anteriores' })).toBeDefined();

    fireEvent.click(panel.getByRole('button', { name: 'Volver' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByLabelText('ruta').textContent).toBe('/inicio');
  });
});
