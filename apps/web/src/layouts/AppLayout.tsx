import { Outlet, useLocation, useNavigate } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { navItemsByRole } from '@/components/layout/nav-items';
import { useSession } from '@/lib/auth/session';

/**
 * Marco de todas las páginas privadas: conecta `AppShell` con la sesión y la
 * ruta. Se mantiene dentro de `RequireAuth`, así que aquí siempre hay sesión.
 */
export function AppLayout() {
  const { user, logout } = useSession();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // RequireAuth ya lo garantiza; esto es solo para que TypeScript lo sepa.
  if (!user) return null;

  // Las subrutas (p. ej. /superadmin/schools/new) se quedan en la sección de su menú.
  const section = navItemsByRole[user.role].find((item) => pathname.startsWith(item.href));

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <AppShell
      user={user}
      onLogout={handleLogout}
      institutionLabel={user.tenantName ?? 'Alcaldía de Barranquilla'}
      sectionLabel={section?.label ?? 'Gestión Escolar'}
    >
      <Outlet />
    </AppShell>
  );
}
