import type { Role } from '@nexoedu/shared';
import { Navigate, Outlet, useOutletContext } from 'react-router';
import { homePathForRole } from '@/layouts/navigation.rules';
import { useSession } from '@/lib/auth/session';

/**
 * Deja pasar solo al rol de la sección (por ejemplo `/admin/*` solo para el
 * admin de colegio). A cualquier otro lo devuelve a su propio inicio.
 *
 * Es solo experiencia de usuario: si alguien llega igual, la API lo rechaza.
 *
 * @param props.role Rol dueño de esta sección.
 */
export function RequireRole({ role }: { role: Role }) {
  const { user } = useSession();
  const outletContext = useOutletContext();

  // Va dentro de RequireAuth, así que siempre hay usuario; esto es para TypeScript.
  if (!user) return null;
  if (user.role !== role) return <Navigate to={homePathForRole(user.role)} replace />;
  return <Outlet context={outletContext} />;
}
