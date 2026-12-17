import { zodResolver } from '@hookform/resolvers/zod';
import { ErrorCode, type LoginResponse } from '@nexoedu/shared';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { Button, buttonVariants } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { PasswordStrength } from '@/components/ui/password-strength';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusIcon } from '@/components/ui/status-icon';
import { activateSchema, type ActivateFormValues } from '@/features/auth/activate.schema';
import { useActivateAccount, useActivationInfo } from '@/features/auth/api';
import { AuthLayout } from '@/layouts/AuthLayout';
import { ApiError } from '@/lib/api/client';
import { PASSWORD_MIN_LENGTH } from '@/lib/auth/password.rules';
import { pathAfterActivation } from '@/lib/auth/redirect.rules';
import { useSession } from '@/lib/auth/session';

// Cuánto se ve "Tu cuenta ha sido activada" antes de entrar a la app.
const SUCCESS_DELAY_MS = 1500;

/** El enlace ya no sirve: venció, se usó o lo reemplazó una invitación nueva. */
function isInvalidLink(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === ErrorCode.TOKEN_EXPIRED_OR_USED || error.status === 404 || error.status === 410)
  );
}

/**
 * Busca el mensaje que la API devolvió para la contraseña en `details`
 * (por ejemplo, cuando es de las contraseñas comunes que rechaza el back).
 */
function passwordErrorFrom(error: unknown): string | null {
  if (!(error instanceof ApiError) || !Array.isArray(error.details)) return null;
  const detail: unknown = error.details.find(
    (item: unknown) =>
      typeof item === 'object' && item !== null && 'field' in item && item.field === 'password',
  );
  if (typeof detail === 'object' && detail !== null && 'message' in detail) {
    return typeof detail.message === 'string' ? detail.message : null;
  }
  return null;
}

/**
 * Activación de cuenta (`/activate/:token`, HU-14F). El estudiante o el admin
 * llega desde el correo de invitación, crea su contraseña y entra a la app;
 * si le falta aceptar la política, sigue a `/consent`.
 */
export function ActivatePage() {
  const { token = '' } = useParams();
  const info = useActivationInfo(token);
  const [activated, setActivated] = useState<LoginResponse | null>(null);
  const [linkExpired, setLinkExpired] = useState(false);

  if (info.isPending) return <ActivateLoading />;
  if (linkExpired || isInvalidLink(info.error)) return <InvalidLink />;
  if (info.isError) return <ActivateLoadError onRetry={() => info.refetch()} />;
  if (activated) return <Activated response={activated} />;

  return (
    <ActivateForm
      token={token}
      email={info.data.email}
      requiresGuardianConsent={info.data.requiresGuardianConsent}
      onActivated={setActivated}
      onLinkExpired={() => setLinkExpired(true)}
    />
  );
}

interface ActivateFormProps {
  token: string;
  email: string;
  requiresGuardianConsent: boolean;
  onActivated: (response: LoginResponse) => void;
  onLinkExpired: () => void;
}

/** Formulario de la vista ActValido / ActErrores. */
function ActivateForm({
  token,
  email,
  requiresGuardianConsent,
  onActivated,
  onLinkExpired,
}: ActivateFormProps) {
  const activate = useActivateAccount();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ActivateFormValues>({ resolver: zodResolver(activateSchema) });
  const password = useWatch({ control, name: 'password' }) ?? '';

  async function onSubmit(values: ActivateFormValues) {
    try {
      const response = await activate.mutateAsync({ token, password: values.password });
      onActivated(response);
    } catch (error) {
      // Si el enlace venció mientras escribía (o lo reemplazó una invitación
      // nueva), mostramos la misma pantalla que al abrirlo vencido.
      if (isInvalidLink(error)) {
        onLinkExpired();
        return;
      }
      // Si el problema es la contraseña, el mensaje va debajo del campo y no arriba.
      const passwordError = passwordErrorFrom(error);
      if (passwordError) {
        setError('password', { message: passwordError });
        return;
      }
      const message = error instanceof ApiError ? error.message : 'Intenta de nuevo en un momento.';
      setError('root', { message });
    }
  }

  return (
    <AuthLayout>
      <h1 className="text-xl leading-tight font-semibold lg:text-[40px] lg:leading-[1.1]">
        Activa tu cuenta
      </h1>
      <p className="text-[15px] text-muted-foreground lg:text-base">
        Crea una contraseña para ingresar a NexoEdu.
      </p>

      {errors.root ? (
        <Callout tone="danger" title="No fue posible activar la cuenta.">
          {errors.root.message}
        </Callout>
      ) : null}

      <form className="flex flex-col gap-4 lg:gap-5" onSubmit={handleSubmit(onSubmit)} noValidate>
        <FormField
          label="Correo"
          htmlFor="email"
          hint="Este es el correo con el que tu institución te registró. No se puede modificar."
        >
          <Input id="email" type="email" value={email} readOnly inputSize="lg" />
        </FormField>

        <FormField
          label="Contraseña"
          htmlFor="password"
          error={errors.password?.message}
          hint={`Debe tener mínimo ${PASSWORD_MIN_LENGTH} caracteres.`}
        >
          <PasswordInput
            id="password"
            autoComplete="new-password"
            inputSize="lg"
            aria-invalid={!!errors.password}
            {...register('password')}
          />
          <PasswordStrength password={password} />
        </FormField>

        <FormField
          label="Confirmar contraseña"
          htmlFor="confirmPassword"
          error={errors.confirmPassword?.message}
        >
          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            inputSize="lg"
            aria-invalid={!!errors.confirmPassword}
            {...register('confirmPassword')}
          />
        </FormField>

        <Button type="submit" size="xl" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Activando…' : 'Activar cuenta'}
        </Button>

        {requiresGuardianConsent ? (
          <Callout tone="warning">
            Por ser menor de edad, tu acudiente deberá autorizar el tratamiento de tus datos
            personales desde tu cuenta.
          </Callout>
        ) : null}
      </form>
    </AuthLayout>
  );
}

/**
 * Vista ActExito: abre la sesión y, después de un momento, entra a la app.
 * La sesión se abre aquí y no en el formulario para que el aviso se vea antes
 * de cambiar de pantalla.
 */
function Activated({ response }: { response: LoginResponse }) {
  const { startSession } = useSession();
  const navigate = useNavigate();

  useEffect(() => {
    startSession(response);
    const timer = setTimeout(() => {
      navigate(pathAfterActivation(response.user), { replace: true });
    }, SUCCESS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [response, startSession, navigate]);

  return (
    <AuthLayout centered>
      <StatusIcon tone="success" />
      <h1 className="text-2xl leading-tight font-semibold lg:text-[32px]">
        Tu cuenta ha sido activada
      </h1>
      <Callout tone="success">
        Tu contraseña fue creada correctamente. Estamos iniciando tu sesión.
      </Callout>
      <Button size="xl" className="w-full" disabled>
        Ingresando…
      </Button>
    </AuthLayout>
  );
}

/** Vista ActInvalido: el enlace venció, ya se usó o lo reemplazó otro. */
function InvalidLink() {
  return (
    <AuthLayout centered>
      <StatusIcon tone="warning" />
      <h1 className="text-2xl leading-tight font-semibold lg:text-[32px]">
        El enlace de activación no es válido
      </h1>
      <p className="text-muted-foreground lg:text-base">
        El enlace venció o ya fue utilizado. Solicita a tu institución educativa que te envíe una
        nueva invitación.
      </p>
      <Callout tone="info">
        Si ya activaste tu cuenta, puedes ingresar con tu correo y tu contraseña.
      </Callout>
      <Link
        to="/login"
        className={buttonVariants({ variant: 'outline', size: 'xl', className: 'w-full' })}
      >
        Ir a iniciar sesión
      </Link>
    </AuthLayout>
  );
}

/** Mientras se revisa el enlace. */
function ActivateLoading() {
  return (
    <AuthLayout>
      <span className="sr-only">Revisando el enlace…</span>
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-5 w-full" />
      <Skeleton className="h-[54px] w-full" />
      <Skeleton className="h-[54px] w-full" />
      <Skeleton className="h-[54px] w-full" />
    </AuthLayout>
  );
}

/** La API no respondió (caída o sin red): no es culpa del enlace. */
function ActivateLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <AuthLayout>
      <h1 className="text-xl leading-tight font-semibold lg:text-[40px] lg:leading-[1.1]">
        Activa tu cuenta
      </h1>
      <Callout tone="danger" title="No pudimos revisar tu enlace.">
        Intenta de nuevo en un momento.
      </Callout>
      <Button size="xl" variant="outline" className="w-full" onClick={onRetry}>
        Intentar de nuevo
      </Button>
    </AuthLayout>
  );
}
