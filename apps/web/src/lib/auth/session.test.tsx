import type { LoginResponse } from '@nexoedu/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clear, getAccessToken } from '@/lib/api/token-store';
import { SessionProvider } from './session';
import { useSession } from './session';

// Respuesta ficticia de login/refresh.
function loginResponse(token: string): LoginResponse {
  return {
    accessToken: token,
    expiresIn: 900,
    user: {
      id: 'u-1',
      email: 'admin@demo.edu.co',
      role: 'INSTITUTION_ADMIN',
      tenantId: 't-1',
      tenantName: 'Colegio Demo A',
      mustConsent: false,
    },
  };
}

function mockFetch(handler: (url: string) => Response) {
  const fetchMock = vi.fn((input: RequestInfo | URL) => Promise.resolve(handler(String(input))));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

// Componente de prueba que muestra el estado y deja llamar login/logout con botones.
function Probe() {
  const { status, user, login, logout } = useSession();
  return (
    <>
      <p>
        {status}:{user?.email ?? 'sin usuario'}
      </p>
      <button onClick={() => login({ email: 'admin@demo.edu.co', password: 'secreta-123' })}>
        entrar
      </button>
      <button onClick={() => logout()}>salir</button>
    </>
  );
}

function renderProvider() {
  render(
    <StrictMode>
      <QueryClientProvider client={new QueryClient()}>
        <SessionProvider>
          <Probe />
        </SessionProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}

describe('SessionProvider', () => {
  afterEach(() => {
    cleanup();
    clear();
    vi.unstubAllGlobals();
  });

  it('recupera la sesión con un solo refresh aunque React monte dos veces', async () => {
    const fetchMock = mockFetch(() => Response.json(loginResponse('token-1')));

    renderProvider();

    expect(await screen.findByText('authenticated:admin@demo.edu.co')).toBeDefined();
    expect(getAccessToken()).toBe('token-1');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('queda sin sesión si el refresh falla', async () => {
    mockFetch(() => new Response(null, { status: 401 }));

    renderProvider();

    expect(await screen.findByText('anonymous:sin usuario')).toBeDefined();
    expect(getAccessToken()).toBeNull();
  });

  it('inicia sesión y luego la cierra', async () => {
    const fetchMock = mockFetch((url) => {
      if (url === '/api/auth/refresh') return new Response(null, { status: 401 });
      if (url === '/api/auth/login') return Response.json(loginResponse('token-2'));
      return new Response(null, { status: 204 });
    });
    renderProvider();
    await screen.findByText('anonymous:sin usuario');

    fireEvent.click(screen.getByRole('button', { name: 'entrar' }));
    expect(await screen.findByText('authenticated:admin@demo.edu.co')).toBeDefined();
    expect(getAccessToken()).toBe('token-2');

    fireEvent.click(screen.getByRole('button', { name: 'salir' }));
    await waitFor(() => expect(screen.getByText('anonymous:sin usuario')).toBeDefined());
    expect(getAccessToken()).toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toContain('/api/auth/logout');
  });

  it('si el logout responde 401 por token vencido, renueva y repite el logout', async () => {
    let logoutCalls = 0;
    const fetchMock = mockFetch((url) => {
      if (url === '/api/auth/refresh') return Response.json(loginResponse('token-3'));
      if (url === '/api/auth/logout') {
        logoutCalls += 1;
        return new Response(null, { status: logoutCalls === 1 ? 401 : 204 });
      }
      return new Response(null, { status: 404 });
    });
    renderProvider();
    await screen.findByText('authenticated:admin@demo.edu.co');

    fireEvent.click(screen.getByRole('button', { name: 'salir' }));
    await waitFor(() => expect(screen.getByText('anonymous:sin usuario')).toBeDefined());

    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls.filter((url) => url === '/api/auth/logout')).toHaveLength(2);
    expect(urls.slice(-3)).toEqual(['/api/auth/logout', '/api/auth/refresh', '/api/auth/logout']);
    expect(getAccessToken()).toBeNull();
  });
});
