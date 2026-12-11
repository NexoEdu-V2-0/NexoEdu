import { Navigate } from 'react-router';
import { fakeSessionUser } from '@/layouts/fake-session';
import { homePathForRole } from '@/layouts/navigation.rules';

/**
 * Ruta `/`: no hay página pública de inicio (contratos.md §5), así que solo
 * manda a cada quien a donde le toca.
 */
export function RootRedirect() {
  // TODO(T1.10): con la sesión real, sin sesión ir a /login.
  const user = fakeSessionUser;
  return <Navigate to={homePathForRole(user.role)} replace />;
}
