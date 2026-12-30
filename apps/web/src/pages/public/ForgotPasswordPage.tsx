import { zodResolver } from '@hookform/resolvers/zod';
import type { ForgotPasswordRequest } from '@nexoedu/shared';
import { Mail } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { AuthField } from '@/components/auth/AuthField';
import { AuthLink, authLinkClass } from '@/components/auth/AuthLink';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { BACK_STATE } from '@/components/auth/back-state';
import { Button, buttonVariants } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Input } from '@/components/ui/input';
import { StatusIcon } from '@/components/ui/status-icon';
import { useForgotPassword } from '@/features/auth/api';
import { authErrorMessage } from '@/features/auth/auth-errors';
import { forgotPasswordSchema } from '@/features/auth/password.schema';
import { toastApiError } from '@/lib/api/errors';

/** Lo que se envió: el correo (para reenviar) y el mensaje que respondió la API. */
interface SentRequest {
  email: string;
  message: string;
}

/**
 * Recuperar la contraseña (`/forgot-password`, HU-15F): pide el correo y después
 * avisa que lo revise. El aviso es el mismo exista o no la cuenta, para que nadie
 * use esta pantalla para averiguar qué correos están registrados.
 */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<SentRequest | null>(null);

  if (sent) {
    return <EmailSent sent={sent} onBack={() => setSent(null)} />;
  }
  return (
    <ForgotPasswordForm
      defaultEmail={email}
      onSent={(request) => {
        setEmail(request.email);
        setSent(request);
      }}
    />
  );
}

interface ForgotPasswordFormProps {
  defaultEmail: string;
  onSent: (sent: SentRequest) => void;
}

/** Vista MainOlvide. */
function ForgotPasswordForm({ defaultEmail, onSent }: ForgotPasswordFormProps) {
  const forgotPassword = useForgotPassword();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, submitCount },
  } = useForm<ForgotPasswordRequest>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: defaultEmail },
  });

  async function onSubmit({ email }: ForgotPasswordRequest) {
    try {
      const { message } = await forgotPassword.mutateAsync({ email });
      onSent({ email, message });
    } catch (error) {
      setError('root', { message: authErrorMessage(error) });
    }
  }

  return (
    <AuthScreen
      title="Recupera tu contraseña"
      description="Escribe el correo de tu cuenta y te enviaremos un enlace para crear una contraseña nueva."
      onBack={() => navigate('/login', { state: BACK_STATE })}
    >
      {errors.root ? (
        <Callout
          key={submitCount}
          tone="danger"
          glass
          title="No pudimos enviar el enlace."
          className="auth-shake"
        >
          {errors.root.message}
        </Callout>
      ) : null}
      <form
        className="flex flex-col gap-[18px] short:gap-3"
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
        <Button type="submit" variant="brand" size="xl" disabled={isSubmitting}>
          {isSubmitting ? 'Enviando…' : 'Enviar enlace'}
        </Button>
      </form>
      <AuthLink to="/login" state={BACK_STATE} className="self-center">
        Volver a iniciar sesión
      </AuthLink>
    </AuthScreen>
  );
}

/** Vista MainEnviado. */
function EmailSent({ sent, onBack }: { sent: SentRequest; onBack: () => void }) {
  const forgotPassword = useForgotPassword();

  function resend() {
    forgotPassword.mutate(
      { email: sent.email },
      {
        onSuccess: () => toast.success('Listo, pedimos el enlace otra vez.'),
        onError: toastApiError,
      },
    );
  }

  return (
    <AuthScreen
      icon={<StatusIcon tone="sent" />}
      title="Revisa tu correo"
      description={sent.message}
      onBack={onBack}
    >
      <p className="text-sm text-white/80 wide:text-base">
        El enlace sirve una sola vez y vence en 1 hora.
      </p>
      <Link
        to="/login"
        state={BACK_STATE}
        className={buttonVariants({ variant: 'brand', size: 'xl' })}
      >
        Volver a iniciar sesión
      </Link>
      <button
        type="button"
        className={authLinkClass}
        onClick={resend}
        disabled={forgotPassword.isPending}
      >
        {forgotPassword.isPending ? 'Enviando…' : '¿No te llegó? Enviar otra vez'}
      </button>
    </AuthScreen>
  );
}
