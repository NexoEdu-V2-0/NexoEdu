import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RequireRole } from './RequireRole';

let role = 'STUDENT';
vi.mock('@/lib/auth/session', () => ({ useSession: () => ({ user: { role } }) }));

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<RequireRole role="INSTITUTION_ADMIN" />}>
          <Route path="/admin/students" element={<p>Estudiantes del colegio</p>} />
        </Route>
        <Route path="/student/profile" element={<p>Inicio estudiante</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RequireRole', () => {
  afterEach(() => {
    cleanup();
  });

  it('deja pasar al rol de la sección', () => {
    role = 'INSTITUTION_ADMIN';
    renderAt('/admin/students');
    expect(screen.getByText('Estudiantes del colegio')).toBeDefined();
  });

  it('devuelve a su inicio a un rol que no es de la sección', () => {
    role = 'STUDENT';
    renderAt('/admin/students');
    expect(screen.getByText('Inicio estudiante')).toBeDefined();
    expect(screen.queryByText('Estudiantes del colegio')).toBeNull();
  });
});
