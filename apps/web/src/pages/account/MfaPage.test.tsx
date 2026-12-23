import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { getPendingMfaSetup, setPendingMfaSetup } from '@/lib/auth/mfa-memory';
import { MfaPage } from './MfaPage';

const apiFetch = vi.fn();
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));
let mfaEnabled = false;
vi.mock('@/lib/auth/session', () => ({
  useSession: () => ({ user: { role: 'SUPER_ADMIN', mfaEnabled }, startSession: vi.fn() }),
}));

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/account/mfa']}>
        <Routes>
          <Route path="/account/mfa" element={<MfaPage />} />
          <Route path="/account/mfa/setup" element={<p>Recorrido</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function confirmPassword(password: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Configurar' }));
  fireEvent.change(screen.getByLabelText('Contraseña actual'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
}

describe('MfaPage', () => {
  beforeEach(() => {
    apiFetch.mockReset();
    mfaEnabled = false;
    setPendingMfaSetup(null);
  });

  afterEach(() => cleanup());

  it('confirma la contraseña y sigue al recorrido con los datos del QR', async () => {
    apiFetch.mockResolvedValue({ otpauthUrl: 'otpauth://x' });
    renderPage();
    expect(screen.getByText('Sin activar')).toBeDefined();
    confirmPassword('secreta-123');

    expect(await screen.findByText('Recorrido')).toBeDefined();
    expect(getPendingMfaSetup()).toEqual({ from: 'account', otpauthUrl: 'otpauth://x' });
  });

  it('muestra en el campo que la contraseña está mal', async () => {
    apiFetch.mockRejectedValue(
      new ApiError(400, {
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'Datos inválidos.',
        correlationId: 'c-1',
        details: [{ field: 'currentPassword', message: 'La contraseña actual es incorrecta.' }],
      }),
    );
    renderPage();
    confirmPassword('mala');

    expect(await screen.findByText('La contraseña actual es incorrecta.')).toBeDefined();
  });

  it('activa no ofrece configurarla, sino soporte', () => {
    mfaEnabled = true;
    renderPage();

    expect(screen.getByText('Activa')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Configurar' })).toBeNull();
    expect(screen.getByRole('link', { name: 'soporte@nexoedu.local' })).toBeDefined();
  });
});
