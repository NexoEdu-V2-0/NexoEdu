import type { MyExitRequestItem, MyExitRequestsResponse } from '@nexoedu/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MyRequestsPage } from './MyRequestsPage';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function item(overrides: Partial<MyExitRequestItem> = {}): MyExitRequestItem {
  return {
    id: 'r-1',
    kind: 'TRANSFER',
    status: 'PENDING',
    reason: 'Nos mudamos',
    decisionNote: null,
    createdAt: '2026-12-27T15:00:00Z',
    closedAt: null,
    ...overrides,
  };
}

function json(status: number, body: unknown) {
  return Promise.resolve(
    new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

function renderPage(mine: MyExitRequestsResponse) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/catalogs'))
      return json(200, {
        documentTypes: [{ code: 'CC', name: 'Cédula de ciudadanía' }],
        genders: [],
        grades: [],
        localities: [],
        neighborhoods: [],
      });
    if (url.endsWith('/cancel')) return json(204, null);
    if (init?.method === 'POST') return json(201, item());
    return json(200, mine);
  });
  vi.stubGlobal('fetch', fetchMock);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MyRequestsPage />
    </QueryClientProvider>,
  );
  return () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');
}

const start = async () =>
  fireEvent.click(await screen.findByRole('button', { name: 'Solicitar traslado o retiro' }));

describe('MyRequestsPage', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('un mayor de edad pide su retiro sin acudiente', async () => {
    const posts = renderPage({ canRequest: true, requiresGuardian: false, items: [] });
    await start();

    expect(screen.queryByText('Datos del acudiente')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retiro' }));
    fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: 'Voy a trabajar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }));

    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(JSON.parse(String(posts()[0]![1]?.body))).toEqual({
      kind: 'WITHDRAWAL',
      reason: 'Voy a trabajar',
    });
  });

  it('a un menor le pide los datos del acudiente y no envía sin ellos', async () => {
    const posts = renderPage({ canRequest: true, requiresGuardian: true, items: [] });
    await start();
    fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: 'Nos mudamos' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }));

    expect(await screen.findByText('Escribe el nombre completo del acudiente.')).toBeDefined();
    expect(posts()).toHaveLength(0);
  });

  it('con una pendiente no deja pedir otra, pero sí cancelarla', async () => {
    const posts = renderPage({ canRequest: false, requiresGuardian: false, items: [item()] });

    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar solicitud' }));
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(String(posts()[0]![0])).toContain('/me/exit-requests/r-1/cancel');
    expect(screen.queryByRole('button', { name: 'Solicitar traslado o retiro' })).toBeNull();
  });

  it('muestra la respuesta del colegio y deja volver a pedirlo', async () => {
    const rejected = item({
      status: 'REJECTED',
      decisionNote: 'Falta el paz y salvo',
      closedAt: '2026-12-28T15:00:00Z',
    });
    renderPage({ canRequest: true, requiresGuardian: false, items: [rejected] });

    expect(await screen.findByText('Falta el paz y salvo')).toBeDefined();
    expect(screen.getByText('Rechazada')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Solicitar traslado o retiro' })).toBeDefined();
  });
});
