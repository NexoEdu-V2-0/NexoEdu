import { zodResolver } from '@hookform/resolvers/zod';
import type { LoginResponse } from '@nexoedu/shared';
import { Lock, Mail } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { AuthField } from '@/components/auth/AuthField';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { Button, buttonVariants } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusIcon } from '@/components/ui/status-icon';
import { useActivateAccount, useActivationInfo } from '@/features/auth/api';
import { authErrorMessage, isInvalidLink } from '@/features/auth/auth-errors';
import { NewPasswordFields } from '@/features/auth/components/NewPasswordFields';
import { newPasswordSchema, type NewPasswordFormValues } from '@/features/auth/password.schema';
import { fieldErrorsFrom } from '@/features/students/students.rules';
import { ApiError } from '@/lib/api/client';
import { playLoginSweep } from '@/lib/auth/login-sweep';
import { pathAfterActivation } from '@/lib/auth/redirect.rules';
import { useSession } from '@/lib/auth/session';

const TITLE = 'Activa tu cuenta';

// Cuánto se ve "Tu cuenta quedó activada" antes de entrar a la app.
const SUCCESS_DELAY_MS = 1500;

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

/** Formulario de la vista MainActivar / MainActivarErrores. */
function ActivateForm({
  token,
  email,
  requiresGuardianConsent,
  onActivated,
  onLinkExpired,
}: ActivateFormProps) {
  const activate = useActivateAccount();
  const form = useForm<NewPasswordFormValues>({ resolver: zodResolver(newPasswordSchema) });
  const { errors, isSubmitting, submitCount } = form.formState;

  async function onSubmit({ password }: NewPasswordFormValues) {
    try {
      onActivated(await activate.mutateAsync({ token, password }));
    } catch (error) {
      // Si el enlace venció mientras escribía (o lo reemplazó una invitación
      // nueva), mostramos la misma pantalla que al abrirlo vencido.
      if (isInvalidLink(error)) {
        onLinkExpired();
        return;
      }
      // Si el problema es la contraseña, el mensaje va debajo del campo y no arriba.
      const details = error instanceof ApiError ? fieldErrorsFrom(error.details) : [];
      const passwordError = details.find(({ field }) => field === 'password');
      if (passwordError) form.setError('password', { message: passwordError.message });
      else form.setError('root', { message: authErrorMessage(error) });
    }
  }

  return (
    <AuthScreen title={TITLE} description="Crea una contraseña para ingresar a NexoEdu.">
      {errors.root ? (
        <Callout
          key={submitCount}
          tone="danger"
          glass
          title="No fue posible activar la cuenta."
          className="auth-shake"
        >
          {errors.root.message}
        </Callout>
      ) : null}

      <form
        className="flex flex-col gap-[18px] short:gap-3 shorter:gap-2.5"
        onSubmit={form.handleSubmit(onSubmit)}
        noValidate
      >
        <AuthField
          label="Correo"
          id="email"
          icon={Mail}
          trailingIcon={Lock}
          hint="Lo registró tu institución y no se puede cambiar."
        >
          <Input
            id="email"
            type="email"
            value={email}
            readOnly
            tone="glass"
            className="pr-11"
            aria-describedby="email-message"
          />
        </AuthField>
        <NewPasswordFields form={form} label="Contraseña" />
        <Button type="submit" variant="brand" size="xl" disabled={isSubmitting}>
          {isSubmitting ? 'Activando…' : 'Activar cuenta'}
        </Button>
        {requiresGuardianConsent ? (
          <Callout tone="warning" glass>
            Eres menor de edad: tu acudiente deberá autorizar el uso de tus datos desde tu cuenta.
          </Callout>
        ) : null}
      </form>
    </AuthScreen>
  );
}

/**
 * Vista MainActivarExito: abre la sesión y, después de un momento, entra a la app.
 * La sesión se abre aquí y no en el formulario para que el aviso se vea antes
 * de cambiar de pantalla.
 */
function Activated({ response }: { response: LoginResponse }) {
  const { startSession } = useSession();
  const navigate = useNavigate();

  useEffect(() => {
    startSession(response);
    const timer = setTimeout(async () => {
      await playLoginSweep();
      navigate(pathAfterActivation(response.user), { replace: true });
    }, SUCCESS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [response, startSession, navigate]);

  return (
    <AuthScreen
      icon={<StatusIcon tone="success" />}
      title="Tu cuenta quedó activada"
      description="Tu contraseña se creó correctamente. Estamos iniciando tu sesión."
    >
      <Button variant="brand" size="xl" disabled>
        Ingresando…
      </Button>
    </AuthScreen>
  );
}

/** Vista MainVencidoActivar: el enlace venció, ya se usó o lo reemplazó otro. */
function InvalidLink() {
  return (
    <AuthScreen
      icon={<StatusIcon tone="warning" />}
      title="Este enlace ya no sirve"
      description="Puede que haya vencido o que ya lo hayas usado para activar tu cuenta."
    >
      <Callout tone="info" glass>
        Si ya activaste tu cuenta, inicia sesión. Si no, pídele a tu institución que te envíe una
        invitación nueva.
      </Callout>
      <Link to="/login" className={buttonVariants({ variant: 'brand', size: 'xl' })}>
        Ir a iniciar sesión
      </Link>
    </AuthScreen>
  );
}

/** Mientras se revisa el enlace. */
function ActivateLoading() {
  return (
    <AuthScreen title={TITLE}>
      <span className="sr-only">Revisando el enlace…</span>
      <Skeleton className="h-6 bg-white/17" />
      <Skeleton className="h-14 rounded-[18px] bg-white/17 wide:h-16" />
      <Skeleton className="h-14 rounded-[18px] bg-white/17 wide:h-16" />
      <Skeleton className="h-14 rounded-[18px] bg-white/17 wide:h-16" />
    </AuthScreen>
  );
}

/** La API no respondió (caída o sin red): no es culpa del enlace. */
function ActivateLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <AuthScreen title={TITLE}>
      <Callout tone="danger" glass title="No pudimos revisar tu enlace.">
        Intenta de nuevo en un momento.
      </Callout>
      <Button variant="glass" size="xl" onClick={onRetry}>
        Intentar de nuevo
      </Button>
    </AuthScreen>
  );
}
