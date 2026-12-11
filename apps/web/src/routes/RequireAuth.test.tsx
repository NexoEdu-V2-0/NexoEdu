import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionStatus } from '@/lib/auth/use-session';
import { RequireAuth } from './RequireAuth';

let status: SessionStatus = 'loading';
vi.mock('@/lib/auth/use-session', () => ({ useSession: () => ({ status }) }));

function LoginProbe() {
  const location = useLocation();
  return <p>login {location.search}</p>;
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<RequireAuth />}>
          <Route path="/superadmin/schools" element={<p>Página privada</p>} />
        </Route>
        <Route path="/login" element={<LoginProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RequireAuth', () => {
  afterEach(() => {
    cleanup();
  });

  it('muestra un cargando mientras se recupera la sesión', () => {
    status = 'loading';
    renderAt('/superadmin/schools');
    expect(screen.getByLabelText('Cargando sesión')).toBeDefined();
  });

  it('sin sesión manda al login recordando la ruta', () => {
    status = 'anonymous';
    renderAt('/superadmin/schools?page=2');
    expect(
      screen.getByText(`login ?redirectTo=${encodeURIComponent('/superadmin/schools?page=2')}`),
    ).toBeDefined();
  });

  it('con sesión muestra la página', () => {
    status = 'authenticated';
    renderAt('/superadmin/schools');
    expect(screen.getByText('Página privada')).toBeDefined();
  });
});
