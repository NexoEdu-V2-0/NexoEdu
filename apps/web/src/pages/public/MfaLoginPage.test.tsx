import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { getMfaChallenge, setMfaChallenge } from '@/lib/auth/mfa-memory';
import { MfaLoginPage } from './MfaLoginPage';

const apiFetch = vi.fn();
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));
const startSession = vi.fn();
vi.mock('@/lib/auth/session', () => ({
  useSession: () => ({ status: 'anonymous', user: null, startSession }),
}));

/** Login de mentira: muestra el aviso y los parámetros con los que llegó. */
function FakeLogin() {
  const { state, search } = useLocation();
  return (
    <p>
      Login {search} {(state as { notice?: string } | null)?.notice}
    </p>
  );
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/login/mfa?redirectTo=%2Fx']}>
        <Routes>
          <Route path="/login/mfa" element={<MfaLoginPage />} />
          <Route path="/login" element={<FakeLogin />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const typeCode = (value: string) =>
  fireEvent.change(screen.getByLabelText('Código de verificación'), { target: { value } });
const rejectWith = (status: number, code: string, message: string) =>
  apiFetch.mockRejectedValue(
    new ApiError(status, {
      statusCode: status,
      code,
      message,
      correlationId: 'c-1',
    } as ConstructorParameters<typeof ApiError>[1]),
  );

describe('MfaLoginPage', () => {
  beforeEach(() => {
    apiFetch.mockReset();
    startSession.mockReset();
    setMfaChallenge('reto-1');
  });

  afterEach(() => cleanup());

  it('envía el código solo, una vez, al completar los seis dígitos', async () => {
    apiFetch.mockResolvedValue({ accessToken: 'a' });
    renderPage();
    typeCode('12345');
    expect(apiFetch).not.toHaveBeenCalled();
    typeCode('123456');

    await waitFor(() => expect(startSession).toHaveBeenCalledWith({ accessToken: 'a' }));
    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(apiFetch.mock.calls[0]![1].json).toEqual({
      mfaToken: 'reto-1',
      code: '123456',
    });
    expect(getMfaChallenge()).toBeNull();
  });

  it('con un código errado deja intentar otra vez', async () => {
    rejectWith(401, 'MFA_CODE_INVALID', 'Código inválido.');
    renderPage();
    typeCode('000000');

    expect((await screen.findByRole('alert')).textContent).toContain('no es válido o ya venció');
    expect(getMfaChallenge()).toBe('reto-1');
  });

  it('si falla la red conserva el código para reintentar', async () => {
    apiFetch.mockRejectedValue(new TypeError('Failed to fetch'));
    renderPage();
    typeCode('123456');

    await screen.findByRole('alert');
    const input = screen.getByLabelText<HTMLInputElement>('Código de verificación');
    expect(input.value).toBe('123456');
  });

  it.each([
    [429, 'RATE_LIMITED', 'Espera 15 minutos.', 'Espera 15 minutos.'],
    [401, 'UNAUTHORIZED', 'No autorizado.', 'Se acabó el tiempo'],
  ])('con %i %s vuelve al login y explica por qué', async (status, code, message, shown) => {
    rejectWith(status, code, message);
    renderPage();
    typeCode('123456');

    const login = await screen.findByText(/^Login/);
    expect(login.textContent).toContain(shown);
    expect(login.textContent).toContain('?redirectTo=%2Fx');
    expect(getMfaChallenge()).toBeNull();
  });

  it('explica qué hacer sin el celular y deja volver al código', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: '¿No tienes tu celular?' }));
    expect(screen.getByRole('link').getAttribute('href')).toBe('mailto:soporte@nexoedu.local');
    fireEvent.click(screen.getByRole('button', { name: 'Volver al código' }));
    expect(screen.getByLabelText('Código de verificación')).toBeDefined();
  });

  it('sin un ingreso a medias manda al login', () => {
    setMfaChallenge(null);
    renderPage();
    expect(screen.getByText(/^Login/)).toBeDefined();
  });
});
