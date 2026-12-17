import { useEffect } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { renewSession, setConsentRequiredListener } from '@/lib/api/client';
import { CONSENT_PATH, mustGoToConsent } from '@/lib/auth/redirect.rules';
import { useSession } from '@/lib/auth/session';
import { SessionLoading } from './SessionLoading';

/**
 * Envuelve las rutas privadas. Mientras se recupera la sesión muestra un
 * cargando; sin sesión manda al login recordando a dónde quería ir.
 *
 * También manda a `/consent` al estudiante que no ha aceptado la política
 * vigente (HU-31F): al entrar, por `user.mustConsent`, y con la app abierta,
 * cuando una petición responde 403 `CONSENT_REQUIRED`.
 *
 * Es solo experiencia de usuario: quien decide de verdad es la API.
 */
export function RequireAuth() {
  const { status, user, startSession } = useSession();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setConsentRequiredListener(() => {
      // Traemos la sesión al día para que user.mustConsent quede en true y el
      // estudiante no pueda salir de /consent sin aceptar.
      void renewSession().then((response) => {
        if (response) startSession(response);
        navigate(CONSENT_PATH, { replace: true });
      });
    });
    return () => setConsentRequiredListener(null);
  }, [navigate, startSession]);

  if (status === 'loading') return <SessionLoading />;
  if (status === 'anonymous' || !user) {
    const redirectTo = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirectTo=${redirectTo}`} replace />;
  }
  if (mustGoToConsent(user, location.pathname)) {
    return <Navigate to={CONSENT_PATH} replace />;
  }
  return <Outlet />;
}
