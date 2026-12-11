import { Navigate, Outlet, useLocation } from 'react-router';
import { useSession } from '@/lib/auth/use-session';
import { SessionLoading } from './SessionLoading';

/**
 * Envuelve las rutas privadas. Mientras se recupera la sesión muestra un
 * cargando; sin sesión manda al login recordando a dónde quería ir.
 *
 * Es solo experiencia de usuario: quien decide de verdad es la API.
 */
export function RequireAuth() {
  const { status } = useSession();
  const location = useLocation();

  if (status === 'loading') return <SessionLoading />;
  if (status === 'anonymous') {
    const redirectTo = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirectTo=${redirectTo}`} replace />;
  }
  return <Outlet />;
}
