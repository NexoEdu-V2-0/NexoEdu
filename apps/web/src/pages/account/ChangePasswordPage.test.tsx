import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChangePasswordPage } from './ChangePasswordPage';

const success = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast: { success, error: vi.fn() } }));

const PASSWORD = 'clave-larga-2026';

function apiError(statusCode: number, code: string, message: string, details?: unknown) {
  return new Response(
    JSON.stringify({ statusCode, code, message, correlationId: 'c-1', details }),
    { status: statusCode },
  );
}

function mockApi(respond: (url: string) => Response) {
  const fetchMock = vi.fn<typeof fetch>((input) => Promise.resolve(respond(String(input))));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function submit(current: string, next: string, confirm = next) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChangePasswordPage />
    </QueryClientProvider>,
  );
  const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  type('Contraseña actual', current);
  type('Contraseña nueva', next);
  type('Confirma la contraseña nueva', confirm);
  fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
}

describe('ChangePasswordPage', () => {
  beforeEach(() => {
    success.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('pide la contraseña actual y valida la nueva', async () => {
    const fetchMock = mockApi(() => new Response(null, { status: 204 }));
    submit('', 'corta', 'otra');

    expect(await screen.findByText('Escribe tu contraseña actual.')).toBeDefined();
    expect(screen.getByText('La contraseña debe tener mínimo 10 caracteres.')).toBeDefined();
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('cambia la contraseña, avisa y vacía los campos', async () => {
    const fetchMock = mockApi(() => new Response(null, { status: 204 }));
    submit('anterior-123', PASSWORD);

    await waitFor(() => expect(success).toHaveBeenCalledOnce());
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({ currentPassword: 'anterior-123', newPassword: PASSWORD }),
    );
    for (const label of ['Contraseña actual', 'Contraseña nueva', 'Confirma la contraseña nueva']) {
      expect(screen.getByLabelText<HTMLInputElement>(label).value).toBe('');
    }
  });

  it('muestra en su campo que la actual es incorrecta', async () => {
    const message = 'La contraseña actual es incorrecta.';
    mockApi(() =>
      apiError(400, 'VALIDATION_FAILED', message, [{ field: 'currentPassword', message }]),
    );
    submit('mala', PASSWORD);

    expect(await screen.findByText(message)).toBeDefined();
    expect(success).not.toHaveBeenCalled();
  });

  it('si el token venció, renueva la sesión y repite', async () => {
    let attempts = 0;
    const fetchMock = mockApi((url) => {
      if (url.endsWith('/auth/refresh')) {
        return new Response(JSON.stringify({ accessToken: 'nuevo' }), { status: 200 });
      }
      attempts += 1;
      return attempts === 1
        ? apiError(401, 'UNAUTHORIZED', 'La sesión no es válida.')
        : new Response(null, { status: 204 });
    });
    submit('anterior-123', PASSWORD);

    await waitFor(() => expect(success).toHaveBeenCalledOnce());
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
