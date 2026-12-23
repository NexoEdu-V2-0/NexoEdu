import { zodResolver } from '@hookform/resolvers/zod';
import type { MfaSetupRequest } from '@nexoedu/shared';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { PasswordInput } from '@/components/ui/password-input';
import { fieldErrorsFrom } from '@/features/students/students.rules';
import { ApiError } from '@/lib/api/client';
import { useSetupMfa } from '../api';
import { mfaSetupSchema } from '../mfa.rules';

/** Propiedades de {@link MfaPasswordDialog}. */
export interface MfaPasswordDialogProps {
  onClose: () => void;
  /** Recibe la dirección `otpauth://` para seguir con el recorrido. */
  onReady: (otpauthUrl: string) => void;
  /** Errores que no son de la contraseña. */
  onError: (error: unknown) => void;
}

/**
 * Pide la contraseña antes de configurar, para que nadie registre su propio celular
 * desde un equipo que quedó con la sesión abierta. Móntalo solo mientras esté abierto:
 * así la contraseña escrita no queda para la próxima vez.
 */
export function MfaPasswordDialog({ onClose, onReady, onError }: MfaPasswordDialogProps) {
  const setupMfa = useSetupMfa();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<MfaSetupRequest>({
    resolver: zodResolver(mfaSetupSchema),
    defaultValues: { currentPassword: '' },
  });

  async function onSubmit(values: MfaSetupRequest) {
    try {
      const { otpauthUrl } = await setupMfa.mutateAsync(values);
      onReady(otpauthUrl);
    } catch (error) {
      const details = error instanceof ApiError ? fieldErrorsFrom(error.details) : [];
      const current = details.find(({ field }) => field === 'currentPassword');
      if (current) setError('currentPassword', { message: current.message });
      else onError(error);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent showCloseButton={false} className="rounded-2xl text-[15px] sm:max-w-[440px]">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle className="font-brand text-[22px] font-semibold text-baq-blue-600">
              Confirma que eres tú
            </DialogTitle>
            <DialogDescription className="text-[15px] text-text-secondary">
              Escribe tu contraseña para configurar la verificación en dos pasos.
            </DialogDescription>
          </DialogHeader>
          <FormField
            label="Contraseña actual"
            htmlFor="mfa-password"
            error={errors.currentPassword?.message}
          >
            <PasswordInput
              id="mfa-password"
              autoComplete="current-password"
              aria-invalid={!!errors.currentPassword}
              {...register('currentPassword')}
            />
          </FormField>
          <DialogFooter className="m-0 gap-2 border-0 bg-transparent p-0">
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="accent" size="lg" disabled={isSubmitting}>
              {isSubmitting ? 'Verificando…' : 'Continuar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
