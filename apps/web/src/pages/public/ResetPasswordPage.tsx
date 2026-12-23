import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { BACK_STATE } from '@/components/auth/back-state';
import { Button, buttonVariants } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { StatusIcon } from '@/components/ui/status-icon';
import { useResetPassword } from '@/features/auth/api';
import { authErrorMessage, isInvalidLink } from '@/features/auth/auth-errors';
import { NewPasswordFields } from '@/features/auth/components/NewPasswordFields';
import { newPasswordSchema, type NewPasswordFormValues } from '@/features/auth/password.schema';
import { fieldErrorsFrom } from '@/features/students/students.rules';
import { ApiError } from '@/lib/api/client';
import { useSession } from '@/lib/auth/session';

/**
 * Restablecer la contraseña desde el enlace del correo (`/reset-password/:token`,
 * HU-15F). La API no tiene cómo revisar el enlace antes de usarlo, así que si ya
 * no sirve la persona lo sabe al guardar.
 */
export function ResetPasswordPage() {
  const { token = '' } = useParams();
  const [step, setStep] = useState<'form' | 'done' | 'expired'>('form');

  if (step === 'done') return <PasswordReset />;
  if (step === 'expired') return <InvalidLink />;
  return (
    <ResetPasswordForm
      token={token}
      onDone={() => setStep('done')}
      onLinkExpired={() => setStep('expired')}
    />
  );
}

interface ResetPasswordFormProps {
  token: string;
  onDone: () => void;
  onLinkExpired: () => void;
}

/** Vista MainRestablecer. */
function ResetPasswordForm({ token, onDone, onLinkExpired }: ResetPasswordFormProps) {
  const resetPassword = useResetPassword();
  const { status, logout } = useSession();
  const form = useForm<NewPasswordFormValues>({ resolver: zodResolver(newPasswordSchema) });
  const { errors, isSubmitting, submitCount } = form.formState;

  async function onSubmit({ password }: NewPasswordFormValues) {
    try {
      await resetPassword.mutateAsync({ token, newPassword: password });
    } catch (error) {
      if (isInvalidLink(error)) {
        onLinkExpired();
        return;
      }
      const details = error instanceof ApiError ? fieldErrorsFrom(error.details) : [];
      const passwordError = details.find(({ field }) => field === 'newPassword');
      if (passwordError) form.setError('password', { message: passwordError.message });
      else form.setError('root', { message: authErrorMessage(error) });
      return;
    }
    // La API ya cerró las sesiones de la cuenta. Si había una abierta en este
    // navegador también la soltamos; si no, /login la mandaría de vuelta a la app.
    // Un error aquí no importa: la contraseña ya cambió.
    if (status === 'authenticated') await logout().catch(() => undefined);
    onDone();
  }

  return (
    <AuthScreen
      title="Crea una contraseña nueva"
      description="La usarás para ingresar a NexoEdu desde ahora."
    >
      {errors.root ? (
        <Callout
          key={submitCount}
          tone="danger"
          glass
          title="No pudimos guardar la contraseña."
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
        <NewPasswordFields form={form} label="Contraseña nueva" />
        <Button type="submit" variant="brand" size="xl" disabled={isSubmitting}>
          {isSubmitting ? 'Guardando…' : 'Guardar contraseña'}
        </Button>
      </form>
    </AuthScreen>
  );
}

/** Vista MainRestablecida. */
function PasswordReset() {
  return (
    <AuthScreen
      icon={<StatusIcon tone="success" />}
      title="Listo, tu contraseña cambió"
      description="Ya puedes ingresar con tu contraseña nueva. Por seguridad, cerramos las demás sesiones abiertas."
    >
      <Link to="/login" className={buttonVariants({ variant: 'brand', size: 'xl' })}>
        Iniciar sesión
      </Link>
    </AuthScreen>
  );
}

/** Vista MainVencidoReset. */
function InvalidLink() {
  const navigate = useNavigate();
  return (
    <AuthScreen
      icon={<StatusIcon tone="warning" />}
      title="Este enlace ya no sirve"
      description="Los enlaces para restablecer la contraseña vencen en 1 hora, sirven una sola vez y el último que pidas reemplaza a los anteriores."
      onBack={() => navigate('/login', { state: BACK_STATE })}
    >
      <Link to="/forgot-password" className={buttonVariants({ variant: 'brand', size: 'xl' })}>
        Pedir un enlace nuevo
      </Link>
      <Link
        to="/login"
        state={BACK_STATE}
        className={buttonVariants({ variant: 'glass', size: 'xl' })}
      >
        Volver a iniciar sesión
      </Link>
    </AuthScreen>
  );
}
