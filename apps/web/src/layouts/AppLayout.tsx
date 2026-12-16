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
  // "Mi perfil" no está en el menú (va en el de la cuenta), así que se nombra aparte.
  const section = navItemsByRole[user.role].find((item) => pathname.startsWith(item.href));
  const sectionLabel =
    section?.label ?? (pathname.startsWith('/student/profile') ? 'Mi perfil' : 'Gestión Escolar');

  // Con colegio se muestra su marca; sin colegio (superadmin), la de la Alcaldía.
  // TODO: usar el logo del colegio cuando la API lo entregue (propuesta de marca por colegio).
  const school = user.tenantName;

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <AppShell
      user={user}
      onLogout={handleLogout}
      institutionLabel={school ?? 'Alcaldía de Barranquilla'}
      organizationIsotipo={school ? null : undefined}
      organizationSubtitle={school ? 'Institución educativa' : undefined}
      sectionLabel={sectionLabel}
    >
      <Outlet />
    </AppShell>
  );
}
