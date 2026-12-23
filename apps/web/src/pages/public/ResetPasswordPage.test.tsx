import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ResetPasswordPage } from './ResetPasswordPage';

const logout = vi.fn();
let status = 'anonymous';
vi.mock('@/lib/auth/session', () => ({ useSession: () => ({ status, logout }) }));

const PASSWORD = 'clave-larga-2026';

function apiError(statusCode: number, code: string, message: string, details?: unknown) {
  return new Response(
    JSON.stringify({ statusCode, code, message, correlationId: 'c-1', details }),
    { status: statusCode },
  );
}

function mockApi(respond: () => Response) {
  const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(respond()));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/reset-password/abc123']}>
        <Routes>
          <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
          <Route path="/forgot-password" element={<p>Pedir enlace</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function submit(password: string, confirmPassword: string) {
  fireEvent.change(screen.getByLabelText('Contraseña nueva'), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Confirma la contraseña'), {
    target: { value: confirmPassword },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
}

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    status = 'anonymous';
    logout.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('exige mínimo 10 caracteres y que coincidan', async () => {
    const fetchMock = mockApi(() => new Response(null, { status: 204 }));
    renderPage();
    submit('corta', 'otra');

    expect(await screen.findByText('La contraseña debe tener mínimo 10 caracteres.')).toBeDefined();
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('guarda la contraseña con el token del enlace', async () => {
    const fetchMock = mockApi(() => new Response(null, { status: 204 }));
    renderPage();
    submit(PASSWORD, PASSWORD);

    expect(await screen.findByText('Listo, tu contraseña cambió')).toBeDefined();
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({ token: 'abc123', newPassword: PASSWORD }),
    );
    expect(logout).not.toHaveBeenCalled();
  });

  it('cierra la sesión que hubiera abierta en este navegador, aunque falle el logout', async () => {
    status = 'authenticated';
    logout.mockRejectedValue(new Error('sin red'));
    mockApi(() => new Response(null, { status: 204 }));
    renderPage();
    submit(PASSWORD, PASSWORD);

    expect(await screen.findByText('Listo, tu contraseña cambió')).toBeDefined();
    expect(logout).toHaveBeenCalledOnce();
  });

  it('si el enlace ya no sirve, ofrece pedir otro', async () => {
    mockApi(() => apiError(410, 'TOKEN_EXPIRED_OR_USED', 'El enlace ya no es válido.'));
    renderPage();
    submit(PASSWORD, PASSWORD);

    expect(await screen.findByText('Este enlace ya no sirve')).toBeDefined();
    fireEvent.click(screen.getByRole('link', { name: 'Pedir un enlace nuevo' }));
    expect(await screen.findByText('Pedir enlace')).toBeDefined();
  });

  it('muestra debajo del campo el rechazo de una contraseña común', async () => {
    const message = 'Elige una contraseña que no sea de uso común.';
    mockApi(() => apiError(400, 'VALIDATION_FAILED', message, [{ field: 'newPassword', message }]));
    renderPage();
    submit('1234567890', '1234567890');

    expect(await screen.findByText(message)).toBeDefined();
    expect(screen.queryByText('No pudimos guardar la contraseña.')).toBeNull();
  });
});
