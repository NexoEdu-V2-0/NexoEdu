import type { SessionUser } from '@nexoedu/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsentPolicyPage } from './ConsentPolicyPage';

const admin: SessionUser = {
  id: 'u-ia',
  email: 'demo@ejemplo.edu.co',
  role: 'INSTITUTION_ADMIN',
  tenantId: 't-1',
  tenantName: 'Colegio Distrital El Prado',
  mustConsent: false,
};
vi.mock('@/lib/auth/session', () => ({ useSession: () => ({ user: admin }) }));

function json(status: number, body: unknown) {
  return Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );
}

function mockApi(isBaseText?: boolean) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/consents/current-policy'))
      return json(200, {
        version: 'base-2026-12',
        content: 'Texto base',
        publishedAt: '2026-12-10T15:00:00Z',
        ...(isBaseText === undefined ? {} : { isBaseText }),
      });
    if (url.endsWith('/consents/policy') && init?.method === 'PUT') {
      const { content } = JSON.parse(String(init.body)) as { content: string };
      return json(200, {
        version: 'v2',
        content,
        publishedAt: '2026-12-16T15:00:00Z',
        isBaseText: false,
      });
    }
    return Promise.reject(new Error(`ruta inesperada ${url}`));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ConsentPolicyPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ConsentPolicyPage', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('muestra la versión vigente con el badge del texto base', async () => {
    mockApi(true);
    renderPage();

    expect(await screen.findByText('Texto base sin revisar')).toBeDefined();
    expect(screen.getByText('Versión base-2026-12 · publicada el 10/12/2026')).toBeDefined();
  });

  it('sin isBaseText (pendiente back) no muestra el badge', async () => {
    mockApi();
    renderPage();

    await screen.findByText(/Versión base-2026-12/);
    expect(screen.queryByText('Texto base sin revisar')).toBeNull();
  });

  it('avisa que los estudiantes aceptarán otra vez y no publica sin cambios', async () => {
    mockApi(true);
    renderPage();

    expect(
      await screen.findByText(/todos tus estudiantes tendrán que aceptar la política otra vez/),
    ).toBeDefined();
    expect(
      (screen.getByRole('button', { name: 'Publicar nueva versión' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it('pide confirmación y publica la versión nueva', async () => {
    const fetchMock = mockApi(true);
    renderPage();

    const textarea = await screen.findByRole('textbox', { name: /Texto de la política/ });
    fireEvent.change(textarea, { target: { value: 'Política del colegio El Prado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar nueva versión' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('¿Publicar la nueva versión?')).toBeDefined();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Publicar versión' }));

    expect(await screen.findByText('Versión v2 · publicada el 16/12/2026')).toBeDefined();
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({
      content: 'Política del colegio El Prado',
    });
  });

  it('no deja publicar un texto vacío', async () => {
    mockApi(true);
    renderPage();

    const textarea = await screen.findByRole('textbox', { name: /Texto de la política/ });
    fireEvent.change(textarea, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar nueva versión' }));

    expect(await screen.findByText('Escribe el texto de la política.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
