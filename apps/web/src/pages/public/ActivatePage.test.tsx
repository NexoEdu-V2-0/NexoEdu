import type { LoginResponse } from '@nexoedu/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActivatePage } from './ActivatePage';

const startSession = vi.fn();
vi.mock('@/lib/auth/session', () => ({
  useSession: () => ({ status: 'anonymous', user: null, startSession }),
}));

const loginResponse: LoginResponse = {
  accessToken: 'token-de-prueba',
  expiresIn: 900,
  user: {
    id: 'u-1',
    email: 'daniela.ariza@colegio.edu.co',
    role: 'STUDENT',
    tenantId: 't-1',
    tenantName: 'Colegio Demo',
    mustConsent: true,
  },
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function expired() {
  return json(410, {
    statusCode: 410,
    code: 'TOKEN_EXPIRED_OR_USED',
    message: 'El enlace ya no es válido.',
    correlationId: 'c-1',
  });
}

// Responde según la ruta: GET del enlace y POST de la activación.
function mockApi(info: () => Response, activate: () => Response = () => json(200, loginResponse)) {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/auth/activation/')) return Promise.resolve(info());
    if (url.endsWith('/auth/activate')) return Promise.resolve(activate());
    return Promise.reject(new Error(`ruta inesperada ${url}`));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/activate/abc123']}>
        <Routes>
          <Route path="/activate/:token" element={<ActivatePage />} />
          <Route path="/consent" element={<p>Pantalla de consentimiento</p>} />
          <Route path="/login" element={<p>Pantalla de login</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function fillPasswords(password: string, confirmPassword: string) {
  fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Confirma la contraseña'), {
    target: { value: confirmPassword },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Activar cuenta' }));
}

describe('ActivatePage', () => {
  beforeEach(() => {
    startSession.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('muestra el correo y el aviso del acudiente para un menor', async () => {
    mockApi(() =>
      json(200, { email: 'daniela.ariza@colegio.edu.co', requiresGuardianConsent: true }),
    );
    renderPage();

    const email = await screen.findByLabelText('Correo');
    expect((email as HTMLInputElement).value).toBe('daniela.ariza@colegio.edu.co');
    expect((email as HTMLInputElement).readOnly).toBe(true);
    expect(screen.getByText(/tu acudiente deberá autorizar/)).toBeDefined();
  });

  it('deja mostrar u ocultar la confirmación de la contraseña', async () => {
    mockApi(() => json(200, { email: 'ana@colegio.edu.co', requiresGuardianConsent: false }));
    renderPage();

    const confirm = (await screen.findByLabelText('Confirma la contraseña')) as HTMLInputElement;
    expect(confirm.type).toBe('password');

    // Hay dos botones de ojo: el de la contraseña y el de la confirmación.
    const toggles = screen.getAllByRole('button', { name: 'Mostrar contraseña' });
    expect(toggles).toHaveLength(2);
    fireEvent.click(toggles[1]);
    expect(confirm.type).toBe('text');
  });

  it('no muestra el aviso del acudiente a un mayor de edad', async () => {
    mockApi(() => json(200, { email: 'ana@colegio.edu.co', requiresGuardianConsent: false }));
    renderPage();

    await screen.findByLabelText('Correo');
    expect(screen.queryByText(/tu acudiente deberá autorizar/)).toBeNull();
  });

  it('valida el largo y que las contraseñas coincidan antes de enviar', async () => {
    const fetchMock = mockApi(() =>
      json(200, { email: 'ana@colegio.edu.co', requiresGuardianConsent: false }),
    );
    renderPage();
    await screen.findByLabelText('Correo');

    fillPasswords('corta', 'otra');

    expect(await screen.findByText('La contraseña debe tener mínimo 10 caracteres.')).toBeDefined();
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('muestra los requisitos al enfocar la contraseña y avisa cuando coinciden', async () => {
    mockApi(() => json(200, { email: 'ana@colegio.edu.co', requiresGuardianConsent: false }));
    renderPage();
    await screen.findByLabelText('Correo');

    const password = screen.getByLabelText('Contraseña');
    expect(screen.queryByText('Tu contraseña necesita')).toBeNull();
    fireEvent.focus(password);
    expect(screen.queryAllByText('(cumplido)')).toHaveLength(0);
    fireEvent.change(password, { target: { value: 'Abcdefg12!' } });
    expect(screen.getAllByText('(cumplido)')).toHaveLength(2);

    fireEvent.blur(password);
    expect(screen.queryByText('Tu contraseña necesita')).toBeNull();
    fireEvent.change(screen.getByLabelText('Confirma la contraseña'), {
      target: { value: 'Abcdefg12!' },
    });
    expect(screen.getByText('Las contraseñas coinciden.')).toBeDefined();
  });

  it('activa, abre la sesión y sigue al consentimiento', async () => {
    mockApi(() => json(200, { email: 'ana@colegio.edu.co', requiresGuardianConsent: true }));
    renderPage();
    await screen.findByLabelText('Correo');

    fillPasswords('clave-larga-2026', 'clave-larga-2026');

    expect(await screen.findByText('Tu cuenta quedó activada')).toBeDefined();
    // La sesión se abre en un efecto, que puede correr un instante después del aviso.
    await waitFor(() => expect(startSession).toHaveBeenCalledWith(loginResponse));
    expect(
      await screen.findByText('Pantalla de consentimiento', {}, { timeout: 3000 }),
    ).toBeDefined();
  });

  it('muestra el aviso de enlace no válido si la API responde 410', async () => {
    mockApi(expired);
    renderPage();

    expect(await screen.findByText('Este enlace ya no sirve')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Ir a iniciar sesión' })).toBeDefined();
  });

  it('pasa al aviso de enlace no válido si vence mientras escribe', async () => {
    mockApi(
      () => json(200, { email: 'ana@colegio.edu.co', requiresGuardianConsent: false }),
      expired,
    );
    renderPage();
    await screen.findByLabelText('Correo');

    fillPasswords('clave-larga-2026', 'clave-larga-2026');

    expect(await screen.findByText('Este enlace ya no sirve')).toBeDefined();
    expect(startSession).not.toHaveBeenCalled();
  });

  it('muestra debajo del campo el rechazo de una contraseña común', async () => {
    mockApi(
      () => json(200, { email: 'ana@colegio.edu.co', requiresGuardianConsent: false }),
      () =>
        json(400, {
          statusCode: 400,
          code: 'VALIDATION_FAILED',
          message: 'Elige una contraseña que no sea de uso común.',
          correlationId: 'c-2',
          details: [
            { field: 'password', message: 'Elige una contraseña que no sea de uso común.' },
          ],
        }),
    );
    renderPage();
    await screen.findByLabelText('Correo');

    fillPasswords('1234567890', '1234567890');

    expect(await screen.findByText('Elige una contraseña que no sea de uso común.')).toBeDefined();
    expect(screen.queryByText('No fue posible activar la cuenta.')).toBeNull();
    expect(startSession).not.toHaveBeenCalled();
  });
});
