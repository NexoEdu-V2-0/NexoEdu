import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { navItemsByRole } from '@/components/layout/nav-items';
import { AppLayout } from './AppLayout';

// Simulamos una sesión de superadmin (datos ficticios) sin pasar por la API.
const logout = vi.fn().mockResolvedValue(undefined);
vi.mock('@/lib/auth/use-session', () => ({
  useSession: () => ({
    status: 'authenticated',
    user: {
      id: 'u-1',
      email: 'superadmin@nexoedu.test',
      role: 'SUPER_ADMIN',
      tenantId: null,
      tenantName: null,
      mustConsent: false,
    },
    login: vi.fn(),
    logout,
  }),
}));
function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/superadmin/schools" element={<p>Inicio superadmin</p>} />
          <Route path="/admin/students" element={<p>Inicio admin</p>} />
        </Route>
        <Route path="/login" element={<p>Pantalla de login</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AppLayout', () => {
  afterEach(() => {
    cleanup();
  });

  it('muestra el contenido de la ruta y el menú del rol', () => {
    renderAt('/superadmin/schools');

    expect(screen.getByText('Inicio superadmin')).toBeDefined();
    const menu = screen.getByRole('navigation', { name: 'Menú principal' });
    expect(within(menu).getByRole('link', { name: 'Colegios' }).getAttribute('href')).toBe(
      '/superadmin/schools',
    );
    expect(within(menu).queryByRole('link', { name: 'Estudiantes' })).toBeNull();
  });

  it('devuelve al inicio del rol si entra a la sección de otro', () => {
    renderAt('/admin/students');

    expect(screen.getByText('Inicio superadmin')).toBeDefined();
    expect(screen.queryByText('Inicio admin')).toBeNull();
  });

  it('abre el menú en el celular con el botón de menú', async () => {
    renderAt('/superadmin/schools');

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('link', { name: 'Colegios' })).toBeDefined();
  });
});

describe('AppLayout · cerrar sesión', () => {
  afterEach(() => {
    cleanup();
  });

  it('cierra la sesión y lleva al login', async () => {
    renderAt('/superadmin/schools');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));

    expect(await screen.findByText('Pantalla de login')).toBeDefined();
    expect(logout).toHaveBeenCalled();
  });
});

describe('navItemsByRole', () => {
  it('cada rol tiene al menos una entrada con ruta interna', () => {
    for (const items of Object.values(navItemsByRole)) {
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) expect(item.href.startsWith('/')).toBe(true);
    }
  });
});
