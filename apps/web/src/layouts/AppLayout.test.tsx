import { Role } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { breadcrumbsFor, navItemsByRole, sectionLabelFor } from '@/components/layout/nav-items';
import { AppLayout } from './AppLayout';

// Simulamos una sesión de superadmin (datos ficticios) sin pasar por la API.
const logout = vi.fn().mockResolvedValue(undefined);
const session = vi.hoisted(() => ({
  user: {
    id: 'u-1',
    email: 'superadmin@nexoedu.test',
    role: 'SUPER_ADMIN',
    tenantId: null as string | null,
    tenantName: null as string | null,
    mustConsent: false,
  },
}));
const logo = vi.hoisted(() => ({ url: null as string | null }));
vi.mock('@/features/school/api', () => ({
  useSchoolLogo: () => ({ data: { logoUrl: logo.url } }),
}));
vi.mock('@/lib/auth/session', () => ({
  useSession: () => ({ status: 'authenticated', user: session.user, login: vi.fn(), logout }),
}));
// La tarjeta del estudiante consulta la API y tiene sus propias pruebas.
vi.mock('@/features/students/components/MenuStudentCard', () => ({
  MenuStudentCard: () => <a href="/student/profile">Tarjeta del estudiante</a>,
}));
// La campana consulta la API y tiene sus propias pruebas.
vi.mock('@/features/notifications/components/NotificationBell', () => ({
  NotificationBell: () => <button type="button">Notificaciones</button>,
}));

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route
            path="/superadmin/schools"
            element={
              <>
                <p>Inicio superadmin</p>
                <Link to="/superadmin/schools?page=2">Página 2</Link>
                <Link to="/admin/students">Otra pantalla</Link>
              </>
            }
          />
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
    expect(within(menu).getByRole('link', { name: 'Instituciones' }).getAttribute('href')).toBe(
      '/superadmin/schools',
    );
    expect(within(menu).queryByRole('link', { name: 'Estudiantes' })).toBeNull();
  });

  it('empieza desde arriba al cambiar de pantalla, no al cambiar un filtro', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    renderAt('/superadmin/schools');
    fireEvent.click(screen.getByRole('link', { name: 'Página 2' }));
    expect(scrollTo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('link', { name: 'Otra pantalla' }));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    scrollTo.mockRestore();
  });

  it('abre en el celular un menú con textos aunque el escritorio esté colapsado', async () => {
    renderAt('/superadmin/schools');
    fireEvent.click(screen.getByRole('button', { name: 'Contraer menú' }));

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));

    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByRole('link', { name: 'Instituciones' }).textContent).toBe(
      'Instituciones',
    );
  });

  it.each([
    ['Escape', (drawer: HTMLElement) => fireEvent.keyDown(drawer, { key: 'Escape' })],
    [
      'la X',
      (drawer: HTMLElement) =>
        fireEvent.click(within(drawer).getByRole('button', { name: 'Cerrar menú' })),
    ],
    [
      'una entrada',
      (drawer: HTMLElement) =>
        fireEvent.click(within(drawer).getByRole('link', { name: 'Instituciones' })),
    ],
  ])('cierra el menú del celular con %s', async (_label, close) => {
    renderAt('/superadmin/schools');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));

    close(await screen.findByRole('dialog'));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('usa el logo de NexoEdu y el isotipo de la organización', () => {
    renderAt('/superadmin/schools');

    const sidebar = screen.getByRole('complementary', { name: 'Barra lateral de navegación' });
    expect(within(sidebar).queryByRole('img', { name: 'Isotipo NexoEdu' })).toBeNull();
    expect(within(sidebar).getByRole('img', { name: 'NexoEdu' }).getAttribute('src')).toContain(
      'nexoedu-logo-negative-nobg.svg',
    );
    expect(
      within(sidebar).getByRole('img', { name: 'Alcaldía de Barranquilla' }).getAttribute('src'),
    ).toContain('alcaldia-isotipo-negative.svg');
  });

  it('muestra ambos isotipos y oculta el botón de contraer al colapsar', () => {
    renderAt('/superadmin/schools');

    fireEvent.click(screen.getByRole('button', { name: 'Contraer menú' }));

    const sidebar = screen.getByRole('complementary', { name: 'Barra lateral de navegación' });
    expect(sidebar.className).toContain('w-20');
    expect(within(sidebar).queryByRole('button', { name: 'Contraer menú' })).toBeNull();
    expect(within(sidebar).getByRole('button', { name: 'Expandir menú' })).toBeDefined();
    expect(within(sidebar).getByRole('img', { name: 'Isotipo NexoEdu' })).toBeDefined();
    expect(
      within(sidebar).getByRole('img', { name: 'Isotipo Alcaldía de Barranquilla' }),
    ).toBeDefined();
  });

  it('muestra el botón del borde solo al colapsar y expande al pulsarlo', () => {
    renderAt('/superadmin/schools');
    expect(screen.queryByRole('button', { name: 'Expandir barra lateral' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Contraer menú' }));
    fireEvent.click(screen.getByRole('button', { name: 'Expandir barra lateral' }));

    expect(screen.getByRole('button', { name: 'Contraer menú' })).toBeDefined();
  });

  it('expande con un clic en un espacio vacío solo si está colapsado', () => {
    renderAt('/superadmin/schools');
    const sidebar = screen.getByRole('complementary', { name: 'Barra lateral de navegación' });
    const emptySpace = within(sidebar).getByRole('navigation', { name: 'Menú principal' });

    fireEvent.click(emptySpace);
    expect(sidebar.className).not.toContain('w-20');

    fireEvent.click(screen.getByRole('button', { name: 'Contraer menú' }));
    expect(sidebar.className).toContain('w-20');

    fireEvent.click(emptySpace);
    expect(sidebar.className).not.toContain('w-20');
  });

  it('colapsado conserva el nombre de los enlaces y no pierde el foco', () => {
    renderAt('/superadmin/schools');
    const collapse = screen.getByRole('button', { name: 'Contraer menú' });
    collapse.focus();

    fireEvent.click(collapse);

    const sidebar = screen.getByRole('complementary', { name: 'Barra lateral de navegación' });
    expect(within(sidebar).getByRole('link', { name: 'Instituciones' })).toBeDefined();
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Expandir menú');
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

describe('AppLayout · cabecera', () => {
  afterEach(() => {
    cleanup();
  });

  it('muestra la organización y la sección de la ruta', () => {
    renderAt('/superadmin/schools');

    const header = screen.getByRole('banner');
    expect(within(header).getAllByText('Alcaldía de Barranquilla').length).toBeGreaterThan(0);
    expect(within(header).getAllByText('Instituciones').length).toBeGreaterThan(0);
  });
});

describe('AppLayout · campana', () => {
  const superadmin = session.user;
  afterEach(() => {
    cleanup();
    session.user = superadmin;
  });

  it('está en la cabecera, menos para quien aún no acepta la política', () => {
    renderAt('/superadmin/schools');
    const header = within(screen.getByRole('banner'));
    expect(header.getByRole('button', { name: 'Notificaciones' })).toBeDefined();

    cleanup();
    session.user = { ...superadmin, mustConsent: true };
    renderAt('/superadmin/schools');
    expect(screen.queryByRole('button', { name: 'Notificaciones' })).toBeNull();
  });
});

describe('AppLayout · marca de la institución', () => {
  const superadmin = session.user;
  afterEach(() => {
    cleanup();
    session.user = superadmin;
  });

  it('muestra al admin su institución, que lleva a "Mi institución"', () => {
    session.user = {
      ...superadmin,
      role: 'INSTITUTION_ADMIN',
      tenantId: 't-1',
      tenantName: 'I.E.D. Prueba',
    };

    renderAt('/superadmin/schools');

    expect(within(screen.getByRole('banner')).getByText('I.E.D. Prueba')).toBeDefined();
    const sidebar = screen.getByRole('complementary', { name: 'Barra lateral de navegación' });
    expect(within(sidebar).getByRole('img', { name: 'I.E.D. Prueba' })).toBeDefined();
    expect(screen.queryByText('Alcaldía de Barranquilla')).toBeNull();
    const card = within(sidebar).getByRole('link', { name: /I\.E\.D\. Prueba/ });
    expect(card.getAttribute('href')).toBe('/admin/school');
  });

  it('al estudiante le muestra su nombre arriba y su tarjeta en vez de la institución', () => {
    session.user = {
      ...superadmin,
      role: 'STUDENT',
      tenantId: 't-1',
      tenantName: 'I.E.D. Prueba',
      displayName: 'Juan Pérez',
    } as typeof superadmin;

    renderAt('/superadmin/schools');

    expect(within(screen.getByRole('banner')).getByText('Juan Pérez')).toBeDefined();
    const sidebar = screen.getByRole('complementary', { name: 'Barra lateral de navegación' });
    expect(within(sidebar).getByRole('link', { name: 'Tarjeta del estudiante' })).toBeDefined();
    expect(within(sidebar).queryByText('I.E.D. Prueba')).toBeNull();
  });

  it('pinta el logo de la institución cuando tiene uno', () => {
    session.user = {
      ...superadmin,
      role: 'INSTITUTION_ADMIN',
      tenantId: 't-1',
      tenantName: 'I.E.D. Prueba',
    };
    logo.url = '/api/files/logos/a/b.webp';

    renderAt('/superadmin/schools');

    const sidebar = screen.getByRole('complementary', { name: 'Barra lateral de navegación' });
    expect(within(sidebar).getByRole('img', { name: 'I.E.D. Prueba' }).getAttribute('src')).toBe(
      logo.url,
    );
    logo.url = null;
  });

  it('al pulsar los datos del usuario abre su menú y no cierra la sesión', async () => {
    logout.mockClear();
    renderAt('/superadmin/schools');

    fireEvent.click(screen.getByRole('button', { name: /superadmin@nexoedu.test/ }));

    // Sin cabecera ni rol: el admin solo tiene "Cerrar sesión" (sin "Mi perfil").
    const menu = await screen.findByRole('menu');
    expect(within(menu).queryByText(/Superadministrador/)).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: 'Mi perfil' })).toBeNull();
    expect(within(menu).getByRole('menuitem', { name: 'Cerrar sesión' })).toBeDefined();
    expect(logout).not.toHaveBeenCalled();
  });

  it('al estudiante le da "Mi perfil" en el menú de la cuenta y no en la navegación', async () => {
    session.user = { ...superadmin, role: 'STUDENT', tenantId: 't-1', tenantName: 'I.E.D. Prueba' };
    renderAt('/superadmin/schools');

    const navigation = screen.getByRole('navigation', { name: 'Menú principal' });
    expect(within(navigation).queryByText('Mi perfil')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /superadmin@nexoedu.test/ }));

    const menu = await screen.findByRole('menu');
    const profile = within(menu).getByRole('menuitem', { name: 'Mi perfil' });
    expect(profile.getAttribute('href')).toBe('/student/profile');
  });

  it('con el sidebar colapsado deja cerrar la sesión desde el menú', async () => {
    logout.mockClear();
    renderAt('/superadmin/schools');
    fireEvent.click(screen.getByRole('button', { name: 'Contraer menú' }));
    fireEvent.click(screen.getByRole('button', { name: /superadmin@nexoedu.test/ }));

    const menu = await screen.findByRole('menu');
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Cerrar sesión' }));

    expect(logout).toHaveBeenCalled();
  });
});

describe('navItemsByRole', () => {
  it('todas las entradas llevan a una ruta interna', () => {
    for (const items of Object.values(navItemsByRole)) {
      for (const item of items) expect(item.href.startsWith('/')).toBe(true);
    }
  });

  it('el admin de la institución ve su inicio y sus seis secciones y el estudiante, sus campañas y trámites', () => {
    expect(navItemsByRole.INSTITUTION_ADMIN.map((item) => item.label)).toEqual([
      'Inicio',
      'Estudiantes',
      'Traslados y retiros',
      'Carga masiva',
      'Política de datos',
      'Campañas',
      'Mi institución',
    ]);
    expect(navItemsByRole.STUDENT.map((item) => item.label)).toEqual([
      'Mis campañas',
      'Mis trámites',
      'Mi institución',
    ]);
  });
});

describe('sectionLabelFor', () => {
  it('nombra la ruta actual, incluidas las subrutas', () => {
    expect(sectionLabelFor(Role.SUPER_ADMIN, '/superadmin/schools/new')).toBe('Nueva institución');
    expect(sectionLabelFor(Role.INSTITUTION_ADMIN, '/admin/imports')).toBe('Carga masiva');
    expect(sectionLabelFor(Role.INSTITUTION_ADMIN, '/admin/students/123')).toBe(
      'Detalle de estudiante',
    );
  });

  it('nombra aparte las páginas de la carga y el perfil, como el diseño', () => {
    expect(sectionLabelFor(Role.INSTITUTION_ADMIN, '/admin/imports/new')).toBe('Nueva carga');
    expect(sectionLabelFor(Role.INSTITUTION_ADMIN, '/admin/imports/b1')).toBe('Detalle de carga');
    expect(sectionLabelFor(Role.STUDENT, '/student/profile')).toBe('Mi perfil');
  });

  it('nombra las páginas de campañas de los dos roles', () => {
    expect(sectionLabelFor(Role.INSTITUTION_ADMIN, '/admin/campaigns')).toBe('Campañas');
    expect(sectionLabelFor(Role.INSTITUTION_ADMIN, '/admin/campaigns/new')).toBe('Nueva');
    expect(sectionLabelFor(Role.SUPER_ADMIN, '/superadmin/campaigns/c1')).toBe(
      'Detalle de campaña',
    );
    expect(
      breadcrumbsFor(
        Role.INSTITUTION_ADMIN,
        '/admin/campaigns/c1/edit',
        'Institución',
        'Censo 2026',
      ),
    ).toEqual([
      { label: 'Institución' },
      { label: 'Campañas', to: '/admin/campaigns' },
      { label: 'Censo 2026', to: '/admin/campaigns/c1' },
      { label: 'Editar' },
    ]);
  });

  it('sin sección usa "Gestión Escolar"', () => {
    expect(sectionLabelFor(Role.STUDENT, '/otra')).toBe('Gestión Escolar');
  });
});
