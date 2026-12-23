import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { getPendingMfaSetup, setPendingMfaSetup } from '@/lib/auth/mfa-memory';
import { MfaSetupPage } from './MfaSetupPage';

const URL = 'otpauth://totp/NexoEdu:super%40demo.test?secret=JBSWY3DPEHPK3PXP&issuer=NexoEdu';

const apiFetch = vi.fn();
const renewSession = vi.fn();
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
  renewSession: () => renewSession(),
}));
const startSession = vi.fn();
vi.mock('@/lib/auth/session', () => ({
  useSession: () => ({ user: { role: 'SUPER_ADMIN', mfaEnabled: false }, startSession }),
}));

function renderPage({ phone = false, search = '' } = {}) {
  vi.stubGlobal('matchMedia', () => ({
    matches: !phone,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[`/account/mfa/setup${search}`]}>
        <Routes>
          <Route path="/account/mfa/setup" element={<MfaSetupPage />} />
          <Route path="/account/mfa" element={<p>Mi cuenta</p>} />
          <Route path="/superadmin/dashboard" element={<p>Inicio superadmin</p>} />
          <Route path="/superadmin/audit" element={<p>Auditoría</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const typeCode = (value: string) =>
  fireEvent.change(screen.getByLabelText('Código de verificación'), { target: { value } });
const apiError = (status: number, code: string, message: string) =>
  new ApiError(status, {
    statusCode: status,
    code,
    message,
    correlationId: 'c-1',
  } as ConstructorParameters<typeof ApiError>[1]);

describe('MfaSetupPage', () => {
  beforeEach(() => {
    apiFetch.mockReset().mockResolvedValue({ otpauthUrl: URL });
    renewSession.mockReset().mockResolvedValue({ accessToken: 'nuevo' });
    startSession.mockReset();
    setPendingMfaSetup({ from: 'login', currentPassword: 'secreta-123' });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('desde el login ofrece, configura sin volver a pedir la contraseña y entra', async () => {
    renderPage();
    expect(getPendingMfaSetup()).toBeNull();
    press('Configurar ahora');

    expect(await screen.findByText('Escanea este código')).toBeDefined();
    expect(apiFetch.mock.calls[0]![1].json).toEqual({ currentPassword: 'secreta-123' });

    press('Ya lo escaneé');
    apiFetch.mockResolvedValue(undefined);
    typeCode('123456');

    expect(await screen.findByText('Tu cuenta quedó protegida')).toBeDefined();
    expect(apiFetch).toHaveBeenCalledTimes(2);
    expect(startSession).toHaveBeenCalledWith({ accessToken: 'nuevo' });
    press('Entrar a NexoEdu');
    expect(await screen.findByText('Inicio superadmin')).toBeDefined();
  });

  it('«Ahora no» entra a donde iba', async () => {
    renderPage({ search: '?redirectTo=%2Fsuperadmin%2Faudit' });
    press('Ahora no');

    expect(await screen.findByText('Auditoría')).toBeDefined();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('en el celular abre la app en vez de mostrar el QR de entrada', async () => {
    renderPage({ phone: true });
    press('Configurar ahora');

    const open = await screen.findByRole('link', { name: 'Abrir mi app' });
    expect(open.getAttribute('href')).toBe(URL);
    press('No se abre o uso otro celular');
    expect(screen.getByText('JBSW Y3DP EHPK 3PXP')).toBeDefined();
    expect(screen.getByText('super@demo.test')).toBeDefined();

    press('Mostrar el código QR');
    press('Volver');
    expect(screen.getByRole('link', { name: 'Abrir mi app' })).toBeDefined();
  });

  it('al volver atrás conserva el mismo secreto', async () => {
    renderPage();
    press('Configurar ahora');
    await screen.findByText('Escanea este código');
    press('Volver');
    press('Configurar ahora');

    expect(await screen.findByText('Escanea este código')).toBeDefined();
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });

  it('con un código errado sigue en el paso y lo deja vacío', async () => {
    setPendingMfaSetup({ from: 'account', otpauthUrl: URL });
    renderPage();
    press('Ya lo escaneé');
    apiFetch.mockRejectedValue(apiError(400, 'VALIDATION_FAILED', 'Datos inválidos.'));
    typeCode('000000');

    expect((await screen.findByRole('alert')).textContent).toContain('no es válido o ya venció');
    const input = screen.getByLabelText<HTMLInputElement>('Código de verificación');
    expect(input.value).toBe('');
    expect(startSession).not.toHaveBeenCalled();
  });

  it('si ya estaba activa sale y trae la sesión al día', async () => {
    apiFetch.mockRejectedValue(apiError(409, 'MFA_ALREADY_ENABLED', 'Ya está activa.'));
    renderPage();
    press('Configurar ahora');

    expect(await screen.findByText('Inicio superadmin')).toBeDefined();
    expect(startSession).toHaveBeenCalled();
  });

  it('al recargar manda a la cuenta', () => {
    setPendingMfaSetup(null);
    renderPage();
    expect(screen.getByText('Mi cuenta')).toBeDefined();
  });
});
