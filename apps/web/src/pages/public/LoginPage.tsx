import { zodResolver } from '@hookform/resolvers/zod';
import type { LoginRequest } from '@nexoedu/shared';
import { LoaderCircle, Lock, Mail } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { AuthField } from '@/components/auth/AuthField';
import { AuthLink } from '@/components/auth/AuthLink';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { ApiError } from '@/lib/api/client';
import { loginSchema } from '@/lib/auth/login.schema';
import { playLoginSweep } from '@/lib/auth/login-sweep';
import { getPendingMfaSetup, setMfaChallenge, setPendingMfaSetup } from '@/lib/auth/mfa-memory';
import { MFA_SETUP_PATH, pathAfterLogin, shouldOfferMfa } from '@/lib/auth/redirect.rules';
import { useSession } from '@/lib/auth/session';

/**
 * Pantalla de inicio de sesión (`/login`). Al entrar lleva a `redirectTo` si es
 * una ruta interna, o al inicio del rol. Con verificación en dos pasos primero pide
 * el código en `/login/mfa`; al superadmin que no la tiene se le
 * ofrece antes de entrar.
 */
export function LoginPage() {
  const { status, user, login } = useSession();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirectTo');
  const location = useLocation();
  // Por qué lo devolvió `/login/mfa`: se acabó el tiempo o falló demasiadas veces.
  const notice = (location.state as { notice?: string } | null)?.notice;

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, submitCount },
  } = useForm<LoginRequest>({ resolver: zodResolver(loginSchema) });

  // Si ya hay sesión (por ejemplo abrió /login en otra pestaña), no tiene que entrar de nuevo.
  // Mientras se envía, quien decide a dónde ir es onSubmit.
  if (status === 'authenticated' && user && !isSubmitting) {
    if (getPendingMfaSetup()) {
      return <Navigate to={{ pathname: MFA_SETUP_PATH, search: location.search }} replace />;
    }
    return <Navigate to={pathAfterLogin(redirectTo, user.role)} replace />;
  }

  async function onSubmit(values: LoginRequest) {
    try {
      const result = await login(values);
      if ('mfaRequired' in result) {
        setMfaChallenge(result.mfaToken);
        navigate({ pathname: '/login/mfa', search: location.search });
        return;
      }
      if (shouldOfferMfa(result)) {
        setPendingMfaSetup({ from: 'login', currentPassword: values.password });
        navigate({ pathname: MFA_SETUP_PATH, search: location.search }, { replace: true });
        return;
      }
      await playLoginSweep();
      navigate(pathAfterLogin(redirectTo, result.role), { replace: true });
    } catch (error) {
      // La API manda el mismo mensaje para correo o clave malos, para no
      // revelar qué correos existen. Al estudiante retirado, si su clave es
      // correcta, le explica por qué no entra. Lo mostramos tal cual.
      const message =
        error instanceof ApiError
          ? error.message
          : 'No pudimos iniciar sesión. Intenta de nuevo en un momento.';
      setError('root', { message });
    }
  }

  return (
    <AuthScreen
      title="Iniciar sesión"
      description="Ingresa con el correo y la contraseña de tu cuenta."
    >
      {errors.root ? (
        // La llave cambia en cada intento para que el aviso vuelva a sacudirse.
        <Callout key={submitCount} tone="danger" glass className="auth-shake">
          {errors.root.message}
        </Callout>
      ) : notice ? (
        <Callout tone="warning" glass>
          {notice}
        </Callout>
      ) : null}
      <form
        className="flex flex-col gap-[18px] short:gap-3 shorter:gap-2.5"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
      >
        <AuthField label="Correo" id="email" icon={Mail} error={errors.email?.message}>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            placeholder="tucorreo@ejemplo.com"
            tone="glass"
            aria-invalid={!!errors.email}
            aria-describedby="email-message"
            {...register('email')}
          />
        </AuthField>
        <AuthField label="Contraseña" id="password" icon={Lock} error={errors.password?.message}>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            placeholder="Tu contraseña"
            tone="glass"
            aria-invalid={!!errors.password}
            aria-describedby="password-message"
            {...register('password')}
          />
        </AuthField>
        <AuthLink to="/forgot-password" className="-mt-2 self-end">
          ¿Olvidaste tu contraseña?
        </AuthLink>
        <Button
          type="submit"
          variant="brand"
          size="xl"
          disabled={isSubmitting || status === 'loading'}
        >
          {isSubmitting ? (
            <>
              <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
              Verificando…
            </>
          ) : (
            'Ingresar'
          )}
        </Button>
      </form>
      <p className="text-center text-sm text-white/80 wide:text-base">
        ¿Te llegó una invitación de tu institución? Ábrela desde tu correo para activar tu cuenta.
      </p>
    </AuthScreen>
  );
}
