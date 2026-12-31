import { ErrorCode } from '@nexoedu/shared';
import { useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { authLinkClass } from '@/components/auth/AuthLink';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { BACK_STATE } from '@/components/auth/back-state';
import { Button } from '@/components/ui/button';
import { StatusIcon } from '@/components/ui/status-icon';
import { useLoginMfa } from '@/features/auth/api';
import { MfaCodeForm } from '@/features/auth/components/MfaCodeForm';
import { ApiError } from '@/lib/api/client';
import { playLoginSweep } from '@/lib/auth/login-sweep';
import { getMfaChallenge, setMfaChallenge } from '@/lib/auth/mfa-memory';
import { pathAfterLogin } from '@/lib/auth/redirect.rules';
import { useSession } from '@/lib/auth/session';
import { SUPPORT_EMAIL } from '@/lib/support';

/**
 * Segundo paso del login (`/login/mfa`, HU-17F, vista MainMfa): pide el código de la
 * app de autenticación. Solo se llega desde `/login` con la contraseña ya aceptada.
 */
export function MfaLoginPage() {
  const { status, user, startSession } = useSession();
  // Se lee una vez: al borrarlo para salir, esta pantalla no debe redirigir por su cuenta.
  const [mfaToken] = useState(getMfaChallenge);
  const [view, setView] = useState<'code' | 'no-phone' | 'code-again'>('code');
  const loginMfa = useLoginMfa();
  const navigate = useNavigate();
  const { search } = useLocation();
  const [searchParams] = useSearchParams();

  if (status === 'authenticated' && user) {
    return <Navigate to={pathAfterLogin(searchParams.get('redirectTo'), user.role)} replace />;
  }
  if (!mfaToken) return <Navigate to={{ pathname: '/login', search }} replace />;

  function backToLogin(notice?: string) {
    setMfaChallenge(null);
    navigate({ pathname: '/login', search }, { replace: true, state: { ...BACK_STATE, notice } });
  }

  async function sendCode(code: string) {
    if (!mfaToken) return;
    try {
      const response = await loginMfa.mutateAsync({ mfaToken, code });
      setMfaChallenge(null);
      // La sesión se abre con la pantalla ya tapada: al abrirla se redirige sola.
      await playLoginSweep();
      startSession(response);
    } catch (error) {
      const errorCode = error instanceof ApiError ? error.code : null;
      if (errorCode === ErrorCode.UNAUTHORIZED) {
        return backToLogin('Se acabó el tiempo para escribir el código. Ingresa otra vez.');
      }
      // El bloqueo dura más que este intento de ingreso: quedarse aquí no serviría.
      if (error instanceof ApiError && errorCode === ErrorCode.RATE_LIMITED) {
        return backToLogin(error.message);
      }
      throw error;
    }
  }

  if (view === 'no-phone') {
    return (
      <AuthScreen
        key={view}
        direction="forward"
        icon={<StatusIcon tone="phone" />}
        title="¿No tienes tu celular?"
        description={
          <>
            Por seguridad, solo el equipo de soporte puede desactivar la verificación. Escríbeles a{' '}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-white underline">
              {SUPPORT_EMAIL}
            </a>
            . Después entras con tu contraseña y la configuras en el celular nuevo.
          </>
        }
        onBack={() => setView('code-again')}
      >
        <Button type="button" variant="brand" size="xl" onClick={() => setView('code-again')}>
          Volver al código
        </Button>
        <button type="button" onClick={() => backToLogin()} className={authLinkClass}>
          Volver a iniciar sesión
        </button>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      key={view}
      direction={view === 'code-again' ? 'back' : undefined}
      icon={<StatusIcon tone="secure" />}
      title="Verificación en dos pasos"
      description="Abre tu app de autenticación y escribe el código de 6 dígitos."
      onBack={() => backToLogin()}
    >
      <MfaCodeForm submitLabel="Verificar" onCode={sendCode} />
      <button type="button" onClick={() => setView('no-phone')} className={authLinkClass}>
        ¿No tienes tu celular?
      </button>
    </AuthScreen>
  );
}
