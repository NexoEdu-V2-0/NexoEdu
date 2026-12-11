import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { navItemsByRole } from '@/components/layout/nav-items';
import { AppLayout } from './AppLayout';

// El layout usa por ahora el superadmin falso de fake-session.ts.
function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/superadmin/schools" element={<p>Inicio superadmin</p>} />
          <Route path="/admin/students" element={<p>Inicio admin</p>} />
        </Route>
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

describe('navItemsByRole', () => {
  it('cada rol tiene al menos una entrada con ruta interna', () => {
    for (const items of Object.values(navItemsByRole)) {
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) expect(item.href.startsWith('/')).toBe(true);
    }
  });
});
