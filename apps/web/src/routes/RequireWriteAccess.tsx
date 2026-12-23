import { Navigate, Outlet, useOutletContext } from 'react-router';
import { homePathForRole } from '@/layouts/navigation.rules';
import { useReadOnly, useViewedUser } from '@/lib/support/use-support-mode';

/**
 * Cierra los formularios del colegio (crear, cargar, editar) en modo soporte,
 * por si se llega con el enlace: la API rechazaría el envío al final.
 */
export function RequireWriteAccess() {
  const readOnly = useReadOnly();
  const user = useViewedUser();
  const outletContext = useOutletContext();
  if (readOnly && user) return <Navigate to={homePathForRole(user.role)} replace />;
  return <Outlet context={outletContext} />;
}
