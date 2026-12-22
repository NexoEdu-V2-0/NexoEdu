import { zodResolver } from '@hookform/resolvers/zod';
import type { CreateTenantAdminRequest } from '@nexoedu/shared';
import { Send } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DismissibleCallout } from '@/components/ui/dismissible-callout';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';
import { useCreateTenantAdmin } from '../api';
import { createTenantAdminSchema } from '../schema';

/** Propiedades de {@link AddAdminDialog}. */
export interface AddAdminDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenantId: string;
  tenantName: string;
}

/**
 * Alta de un administrador (vistas ColAdminNuevo y ColAdminError). Siempre es
 * una cuenta nueva: un correo que ya existe responde 409 y el mensaje se
 * muestra en el campo.
 */
export function AddAdminDialog({ open, onOpenChange, tenantId, tenantName }: AddAdminDialogProps) {
  const createAdmin = useCreateTenantAdmin(tenantId);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateTenantAdminRequest>({
    resolver: zodResolver(createTenantAdminSchema),
    defaultValues: { email: '' },
  });

  function close(next: boolean) {
    if (!next) reset();
    onOpenChange(next);
  }

  async function onSubmit(values: CreateTenantAdminRequest) {
    try {
      await createAdmin.mutateAsync(values);
      toast.success('Invitación enviada', {
        description: `Enviamos un enlace de activación a ${values.email}.`,
      });
      close(false);
    } catch (error) {
      // 409: el correo ya tiene cuenta (o el colegio no está activo). El
      // mensaje de la API va en el campo, como en la vista ColAdminError.
      if (error instanceof ApiError && error.status === 409) {
        setError('email', { message: error.message });
        return;
      }
      toastApiError(error);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="gap-4 rounded-2xl p-6 text-[15px] sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="font-brand text-[22px] font-semibold text-baq-blue-600">
            Agregar administrador
          </DialogTitle>
          <DialogDescription className="text-[15px] wrap-anywhere text-text-secondary">
            {tenantName}
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <FormField
            label="Correo"
            htmlFor="admin-email"
            required
            hint="Le enviaremos un enlace para que active su cuenta."
            error={errors.email?.message}
          >
            <Input
              id="admin-email"
              type="email"
              autoComplete="off"
              aria-invalid={!!errors.email}
              {...register('email')}
            />
          </FormField>
          <DismissibleCallout id="new-admin-email" tone="info">
            Debe ser un correo <strong>sin cuenta</strong> en NexoEdu: cada persona pertenece a un
            solo colegio.
          </DismissibleCallout>
          <DialogFooter className="m-0 gap-2 border-0 bg-transparent p-0">
            <Button type="button" variant="outline" size="lg" onClick={() => close(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="accent" size="lg" disabled={isSubmitting}>
              <Send aria-hidden="true" />
              {isSubmitting ? 'Enviando…' : 'Enviar invitación'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
