import { zodResolver } from '@hookform/resolvers/zod';
import type { LoginRequest } from '@nexoedu/shared';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { BrandStripe } from '@/components/ui/brand-stripe';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api/client';
import { loginSchema } from '@/lib/auth/login.schema';
import { pathAfterLogin } from '@/lib/auth/redirect.rules';
import { useSession } from '@/lib/auth/use-session';

/**
 * Pantalla de inicio de sesión (`/login`). Al entrar lleva a `redirectTo` si es
 * una ruta interna, o al inicio del rol.
 */
export function LoginPage() {
  const { status, user, login } = useSession();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirectTo');

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginRequest>({ resolver: zodResolver(loginSchema) });

  // Si ya hay sesión (por ejemplo abrió /login en otra pestaña), no tiene que entrar de nuevo.
  if (status === 'authenticated' && user) {
    return <Navigate to={pathAfterLogin(redirectTo, user.role)} replace />;
  }

  async function onSubmit(values: LoginRequest) {
    try {
      const loggedUser = await login(values);
      navigate(pathAfterLogin(redirectTo, loggedUser.role), { replace: true });
    } catch (error) {
      // La API manda el mismo mensaje para correo o clave malos, para no
      // revelar qué correos existen. Lo mostramos tal cual.
      const message =
        error instanceof ApiError
          ? error.message
          : 'No pudimos iniciar sesión. Intenta de nuevo en un momento.';
      setError('root', { message });
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <BrandStripe />
      <main className="flex flex-1 items-center justify-center p-4">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <img src="/nexoedu-logo-color-nobg.svg" alt="NexoEdu" className="mb-2 h-8 w-fit" />
            <CardTitle>Iniciar sesión</CardTitle>
            <CardDescription>Entra con el correo y la contraseña de tu cuenta.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
              <FormField label="Correo" htmlFor="email" error={errors.email?.message}>
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  aria-invalid={!!errors.email}
                  {...register('email')}
                />
              </FormField>
              <FormField label="Contraseña" htmlFor="password" error={errors.password?.message}>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  aria-invalid={!!errors.password}
                  {...register('password')}
                />
              </FormField>
              {errors.root ? (
                <p role="alert" className="text-sm text-destructive">
                  {errors.root.message}
                </p>
              ) : null}
              <Button type="submit" disabled={isSubmitting || status === 'loading'}>
                {isSubmitting ? 'Entrando…' : 'Entrar'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
