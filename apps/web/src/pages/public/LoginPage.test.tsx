import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { isLoginSweepRunning, subscribeLoginSweep } from '@/lib/auth/login-sweep';
import { getMfaChallenge, getPendingMfaSetup, setPendingMfaSetup } from '@/lib/auth/mfa-memory';
import { LoginPage } from './LoginPage';

const login = vi.fn();
vi.mock('@/lib/auth/session', () => ({
  useSession: () => ({ status: 'anonymous', user: null, login, logout: vi.fn() }),
}));

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<p>Recuperar</p>} />
        <Route path="/login/mfa" element={<p>Pide el código</p>} />
        <Route path="/account/mfa/setup" element={<p>Ofrece la verificación</p>} />
        <Route path="/superadmin/dashboard" element={<p>Inicio superadmin</p>} />
        <Route path="/admin/dashboard" element={<p>Inicio admin</p>} />
        <Route path="/admin/students/123" element={<p>Ficha</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

function fill(email: string, password: string) {
  fireEvent.change(screen.getByLabelText('Correo'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
}

describe('LoginPage', () => {
  beforeEach(() => {
    login.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('valida antes de enviar', async () => {
    renderAt('/login');
    fill('ana@', '');

    expect(await screen.findByText('Escribe un correo válido.')).toBeDefined();
    expect(screen.getByText('Escribe tu contraseña.')).toBeDefined();
    expect(login).not.toHaveBeenCalled();
  });

  it('entra y lleva al inicio del rol', async () => {
    login.mockResolvedValue({ role: 'INSTITUTION_ADMIN' });
    renderAt('/login');
    fill('Ana@Demo.edu.co', 'secreta-123');

    expect(await screen.findByText('Inicio admin')).toBeDefined();
    expect(login).toHaveBeenCalledWith({ email: 'ana@demo.edu.co', password: 'secreta-123' });
  });

  it('tapa la pantalla con el barrido antes de entrar', async () => {
    login.mockResolvedValue({ role: 'INSTITUTION_ADMIN' });
    const unsubscribe = subscribeLoginSweep(() => {});
    renderAt('/login');
    fill('ana@demo.edu.co', 'secreta-123');

    await vi.waitFor(() => expect(isLoginSweepRunning()).toBe(true));
    expect(screen.queryByText('Inicio admin')).toBeNull();
    expect(await screen.findByText('Inicio admin')).toBeDefined();
    // Se espera a que termine para que no quede corriendo en la siguiente prueba.
    await vi.waitFor(() => expect(isLoginSweepRunning()).toBe(false), { timeout: 2000 });
    unsubscribe();
  });

  it('lleva a recuperar la contraseña', async () => {
    renderAt('/login');
    fireEvent.click(screen.getByRole('link', { name: '¿Olvidaste tu contraseña?' }));

    expect(await screen.findByText('Recuperar')).toBeDefined();
  });

  it('respeta redirectTo si es una ruta interna', async () => {
    login.mockResolvedValue({ role: 'INSTITUTION_ADMIN' });
    renderAt(`/login?redirectTo=${encodeURIComponent('/admin/students/123')}`);
    fill('ana@demo.edu.co', 'secreta-123');

    expect(await screen.findByText('Ficha')).toBeDefined();
  });

  it('muestra el mensaje genérico del backend si las credenciales fallan', async () => {
    login.mockRejectedValue(
      new ApiError(401, {
        statusCode: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Correo o contraseña incorrectos.',
        correlationId: 'c-1',
      }),
    );
    renderAt('/login');
    fill('ana@demo.edu.co', 'mala');

    expect((await screen.findByRole('alert')).textContent).toBe('Correo o contraseña incorrectos.');
    expect(isLoginSweepRunning()).toBe(false);
  });

  it('al estudiante retirado le explica por qué no entra', async () => {
    const message =
      'Tu colegio registró tu retiro. Podrás entrar cuando tu nuevo colegio te matricule.';
    login.mockRejectedValue(
      new ApiError(401, {
        statusCode: 401,
        code: 'ACCOUNT_WITHDRAWN',
        message,
        correlationId: 'c-1',
      }),
    );
    renderAt('/login');
    fill('ana@demo.edu.co', 'secreta-123');

    expect((await screen.findByRole('alert')).textContent).toBe(message);
  });

  it('con verificación activa pide el código', async () => {
    login.mockResolvedValue({ mfaRequired: true, mfaToken: 'reto-1', expiresIn: 300 });
    renderAt('/login');
    fill('super@demo.test', 'secreta-123');

    expect(await screen.findByText('Pide el código')).toBeDefined();
    expect(getMfaChallenge()).toBe('reto-1');
  });

  it('al superadmin sin verificación se la ofrece antes de entrar', async () => {
    login.mockResolvedValue({ role: 'SUPER_ADMIN', mfaEnabled: false });
    renderAt('/login');
    fill('super@demo.test', 'secreta-123');

    expect(await screen.findByText('Ofrece la verificación')).toBeDefined();
    expect(getPendingMfaSetup()).toEqual({ from: 'login', currentPassword: 'secreta-123' });
    setPendingMfaSetup(null);
  });

  it.each([{ mfaEnabled: true }, {}])('no la ofrece si no hace falta: %o', async (mfa) => {
    login.mockResolvedValue({ role: 'SUPER_ADMIN', ...mfa });
    renderAt('/login');
    fill('super@demo.test', 'secreta-123');

    expect(await screen.findByText('Inicio superadmin')).toBeDefined();
  });
});
