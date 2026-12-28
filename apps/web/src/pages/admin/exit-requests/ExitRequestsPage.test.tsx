import type { ExitRequestItem, PageResult } from '@nexoedu/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExitRequestsPage } from './ExitRequestsPage';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const pending: ExitRequestItem = {
  id: 'r-1',
  kind: 'TRANSFER',
  status: 'PENDING',
  reason: 'Nos mudamos de barrio',
  decisionNote: null,
  createdAt: '2026-12-27T15:00:00Z',
  closedAt: null,
  requestedBy: 'STUDENT',
  student: {
    id: 's-1',
    firstNames: 'Daniela',
    lastNames: 'Ariza',
    documentTypeCode: 'TI',
    documentNumber: '1043567890',
    gradeCode: '9',
    groupName: null,
  },
  guardian: {
    fullName: 'Ana Prueba',
    documentTypeCode: 'CC',
    documentNumber: '123',
    relationship: 'Madre',
  },
};

function renderPage(items: ExitRequestItem[]) {
  const page: PageResult<ExitRequestItem> = { items, total: items.length, page: 1, pageSize: 20 };
  const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) =>
    Promise.resolve(
      init?.method === 'POST'
        ? new Response(null, { status: 204 })
        : new Response(JSON.stringify(page), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ExitRequestsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');
}

const review = async () =>
  fireEvent.click(await screen.findByRole('button', { name: 'Revisar: Daniela Ariza' }));

describe('ExitRequestsPage', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('muestra el motivo y el acudiente, y acepta solo después de confirmar', async () => {
    const posts = renderPage([pending]);
    await review();

    expect(screen.getByText('Nos mudamos de barrio')).toBeDefined();
    expect(screen.getByText('Ana Prueba (Madre) · CC 123')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar solicitud' }));
    expect(posts()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar y retirar' }));

    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(String(posts()[0]![0])).toContain('/exit-requests/r-1/accept');
  });

  it('para rechazar pide escribir la respuesta', async () => {
    const posts = renderPage([pending]);
    await review();
    fireEvent.click(screen.getByRole('button', { name: 'Rechazar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Rechazar solicitud' }));
    expect(await screen.findByText('Escribe por qué no la aceptas.')).toBeDefined();
    expect(posts()).toHaveLength(0);

    fireEvent.change(screen.getByLabelText(/Respuesta para el estudiante/), {
      target: { value: 'Falta el paz y salvo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Rechazar solicitud' }));
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(JSON.parse(String(posts()[0]![1]?.body))).toEqual({ note: 'Falta el paz y salvo' });
  });

  it('una ya respondida solo se puede consultar', async () => {
    renderPage([{ ...pending, status: 'ACCEPTED', closedAt: '2026-12-28T15:00:00Z' }]);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver detalle: Daniela Ariza' }));
    expect(screen.queryByRole('button', { name: 'Aceptar solicitud' })).toBeNull();
  });

  it('sin solicitudes lo dice', async () => {
    renderPage([]);
    expect(await screen.findByText('Aún no hay solicitudes')).toBeDefined();
  });
});
