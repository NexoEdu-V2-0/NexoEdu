import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@nexoedu/shared';
import type { SessionStatus } from '@/lib/auth/session';
import { RequireAuth } from './RequireAuth';

let status: SessionStatus = 'loading';
let user: SessionUser | null = null;
vi.mock('@/lib/auth/session', () => ({
  useSession: () => ({ status, user, startSession: vi.fn() }),
}));

function sessionUser(role: SessionUser['role'], mustConsent: boolean): SessionUser {
  return {
    id: 'u-1',
    email: 'ana@colegio.edu.co',
    role,
    tenantId: 't-1',
    tenantName: 'Colegio Demo',
    mustConsent,
  };
}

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
          <Route path="/student/profile" element={<p>Perfil del estudiante</p>} />
          <Route path="/consent" element={<p>Pantalla de consentimiento</p>} />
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
    user = sessionUser('SUPER_ADMIN', false);
    renderAt('/superadmin/schools');
    expect(screen.getByText('Página privada')).toBeDefined();
  });

  it('manda a /consent al estudiante que no ha aceptado la política', () => {
    status = 'authenticated';
    user = sessionUser('STUDENT', true);
    renderAt('/student/profile');
    expect(screen.getByText('Pantalla de consentimiento')).toBeDefined();
  });

  it('deja pasar al estudiante que ya aceptó', () => {
    status = 'authenticated';
    user = sessionUser('STUDENT', false);
    renderAt('/student/profile');
    expect(screen.getByText('Perfil del estudiante')).toBeDefined();
  });
});
