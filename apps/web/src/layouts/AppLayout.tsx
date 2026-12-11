import type { SessionUser } from '@nexoedu/shared';
import { LogOut, Menu } from 'lucide-react';
import { useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { navItemsByRole } from '@/components/layout/nav-items';
import { BrandStripe } from '@/components/ui/brand-stripe';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { fakeSessionUser } from './fake-session';
import { canRoleSeePath, homePathForRole } from './navigation.rules';

/**
 * Marco de todas las páginas privadas: franja institucional, cabecera con el
 * colegio y el usuario, menú del rol (lateral en escritorio, desplegable en el
 * celular) y el contenido de la ruta en `<Outlet />`.
 */
export function AppLayout() {
  // TODO(T1.10): leer el usuario de useSession().
  const user = fakeSessionUser;
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  // Si alguien entra a la sección de otro rol (un estudiante en /admin), lo
  // devolvemos a su inicio. Es solo para la experiencia: la API igual lo rechaza.
  if (!canRoleSeePath(user.role, pathname)) {
    return <Navigate to={homePathForRole(user.role)} replace />;
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <BrandStripe />
      <header className="flex h-14 items-center gap-2 border-b border-border-subtle px-3 md:px-6">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label="Abrir menú"
          onClick={() => setMenuOpen(true)}
        >
          <Menu />
        </Button>
        <img src="/nexoedu-logo-color-nobg.svg" alt="NexoEdu" className="h-7" />
        <p className="ml-2 hidden truncate text-sm text-text-secondary sm:block">
          {organizationName(user)}
        </p>
        <UserMenu user={user} />
      </header>

      <div className="flex flex-1">
        <aside className="hidden w-60 shrink-0 border-r border-border-subtle p-3 md:block">
          <NavList user={user} />
        </aside>
        <main className="min-w-0 flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>

      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogContent>
          <DialogTitle>Menú</DialogTitle>
          <p className="text-sm text-text-secondary">{organizationName(user)}</p>
          <NavList user={user} onNavigate={() => setMenuOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

// El superadmin no tiene colegio: trabaja para la Secretaría de Educación.
function organizationName(user: SessionUser): string {
  return user.tenantName ?? 'Secretaría de Educación de Barranquilla';
}

function NavList({ user, onNavigate }: { user: SessionUser; onNavigate?: () => void }) {
  return (
    <nav aria-label="Menú principal">
      <ul className="flex flex-col gap-1">
        {navItemsByRole[user.role].map(({ label, href, icon: Icon }) => (
          <li key={href}>
            <NavLink
              to={href}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  buttonVariants({ variant: isActive ? 'secondary' : 'ghost' }),
                  'w-full justify-start',
                )
              }
            >
              <Icon />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function UserMenu({ user }: { user: SessionUser }) {
  return (
    <div className="ml-auto flex items-center gap-2">
      <span className="hidden max-w-48 truncate text-sm text-text-secondary sm:inline">
        {user.email}
      </span>
      {/* TODO(T1.10): conectar con logout() de la sesión (POST /api/auth/logout). */}
      <Button variant="outline" size="sm" disabled>
        <LogOut />
        Cerrar sesión
      </Button>
    </div>
  );
}
