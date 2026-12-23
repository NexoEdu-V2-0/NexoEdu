import { zodResolver } from '@hookform/resolvers/zod';
import type { ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { PasswordInput } from '@/components/ui/password-input';
import { PasswordStrength } from '@/components/ui/password-strength';
import { useChangePassword } from '@/features/auth/api';
import {
  changePasswordSchema,
  type ChangePasswordFormValues,
} from '@/features/auth/password.schema';
import { fieldErrorsFrom } from '@/features/students/students.rules';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';
import { PASSWORD_MIN_LENGTH } from '@/lib/auth/password.rules';

/**
 * Sección "Cambiar contraseña" (`/account/password`, HU-15F). Se llega desde el
 * menú de la cuenta con cualquier rol. Pide la contraseña actual para que nadie
 * la cambie desde un equipo que quedó con la sesión abierta.
 */
export function ChangePasswordPage() {
  const changePassword = useChangePassword();
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', password: '', confirmPassword: '' },
  });
  const password = useWatch({ control, name: 'password' });

  async function onSubmit(values: ChangePasswordFormValues) {
    try {
      await changePassword.mutateAsync({
        currentPassword: values.currentPassword,
        newPassword: values.password,
      });
      toast.success('Tu contraseña cambió', { description: 'Úsala la próxima vez que ingreses.' });
      // Vacía los campos: la contraseña no se queda escrita en pantalla.
      reset();
    } catch (error) {
      const details = error instanceof ApiError ? fieldErrorsFrom(error.details) : [];
      const current = details.find(({ field }) => field === 'currentPassword');
      const next = details.find(({ field }) => field === 'newPassword');
      if (current) setError('currentPassword', { message: current.message });
      if (next) setError('password', { message: next.message });
      if (!current && !next) toastApiError(error);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Cambiar contraseña"
        meta="Si tienes la sesión abierta en otros equipos, la cerraremos allí."
      />
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <FormSection title="Confirma que eres tú" description="Escribe la contraseña que usas hoy.">
          <FormField
            label="Contraseña actual"
            htmlFor="current-password"
            error={errors.currentPassword?.message}
          >
            <PasswordInput
              id="current-password"
              autoComplete="current-password"
              aria-invalid={!!errors.currentPassword}
              {...register('currentPassword')}
            />
          </FormField>
        </FormSection>

        <FormSection
          title="Elige la nueva"
          description={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres. Es más segura si mezclas mayúsculas, números o símbolos.`}
        >
          <FormField
            label="Contraseña nueva"
            htmlFor="new-password"
            error={errors.password?.message}
          >
            <PasswordInput
              id="new-password"
              autoComplete="new-password"
              aria-invalid={!!errors.password}
              {...register('password')}
            />
            <PasswordStrength password={password} />
          </FormField>
          <FormField
            label="Confirma la contraseña nueva"
            htmlFor="confirm-password"
            error={errors.confirmPassword?.message}
          >
            <PasswordInput
              id="confirm-password"
              autoComplete="new-password"
              aria-invalid={!!errors.confirmPassword}
              {...register('confirmPassword')}
            />
          </FormField>
        </FormSection>

        <div className="flex flex-col pt-6 sm:items-end">
          <Button type="submit" variant="accent" size="lg" disabled={isSubmitting}>
            {isSubmitting ? 'Guardando…' : 'Guardar contraseña'}
          </Button>
        </div>
      </form>
    </div>
  );
}

interface FormSectionProps {
  title: string;
  description: string;
  children: ReactNode;
}

/**
 * Parte del formulario: en escritorio la explicación va a la izquierda y los
 * campos a la derecha, de a dos por fila; en el celular, todo en una columna.
 */
function FormSection({ title, description, children }: FormSectionProps) {
  return (
    <section className="grid gap-x-10 gap-y-4 border-b border-border-subtle py-6 first:pt-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <div>
        <h2 className="text-lg text-baq-blue-600">{title}</h2>
        <p className="mt-1 text-[15px] leading-normal text-text-secondary">{description}</p>
      </div>
      <div className="grid items-start gap-5 md:grid-cols-2">{children}</div>
    </section>
  );
}
