import { Navigate } from 'react-router';
import { homePathForRole } from '@/layouts/navigation.rules';
import { useSession } from '@/lib/auth/use-session';
import { SessionLoading } from './SessionLoading';

/**
 * Ruta `/`: no hay página pública de inicio (contratos.md §5), así que solo
 * manda a cada quien a donde le toca: al login o al inicio de su rol.
 */
export function RootRedirect() {
  const { status, user } = useSession();

  if (status === 'loading') return <SessionLoading />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={homePathForRole(user.role)} replace />;
}
