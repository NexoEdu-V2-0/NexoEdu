import { zodResolver } from '@hookform/resolvers/zod';
import { Check } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { fieldErrorsFrom } from '@/features/students/students.rules';
import { schoolContactSchema } from '@/features/tenants/schema';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';
import { useUpdateSchoolContact } from '../api';
import { buildContactUpdate, toContactForm } from '../school.rules';
import type { MySchool, SchoolContactValues } from '../types';
import { SchoolDialog } from './SchoolDialog';

/** Diálogo "Editar datos de contacto" del admin del colegio. */
export function EditContactDialog({
  tenantId,
  school,
  onClose,
}: {
  tenantId: string | null;
  school: MySchool;
  onClose: () => void;
}) {
  const update = useUpdateSchoolContact(tenantId);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitted },
  } = useForm<SchoolContactValues>({
    resolver: zodResolver(schoolContactSchema),
    defaultValues: toContactForm(school),
  });

  async function onSubmit(values: SchoolContactValues) {
    const changes = buildContactUpdate(school, values);
    if (!changes) {
      onClose();
      return;
    }
    try {
      await update.mutateAsync(changes);
      toast.success('Datos de contacto actualizados');
      onClose();
    } catch (error) {
      const details = error instanceof ApiError ? fieldErrorsFrom(error.details) : [];
      const known = details.filter(({ field }) => field in values);
      for (const { field, message } of known) {
        setError(field as keyof SchoolContactValues, { message });
      }
      if (known.length === 0) toastApiError(error);
    }
  }

  return (
    <SchoolDialog
      title="Editar datos de contacto"
      description="Los cambios quedan en la auditoría."
      onClose={onClose}
    >
      <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        {isSubmitted && Object.keys(errors).length > 0 ? (
          <Callout tone="danger" title="No se pudo guardar.">
            Revisa los campos marcados en rojo.
          </Callout>
        ) : null}

        <FormField
          label="Rector(a)"
          optional
          htmlFor="contact-principal"
          hint="Nombres y apellidos."
          error={errors.principalName?.message}
        >
          <Input
            id="contact-principal"
            aria-invalid={!!errors.principalName}
            {...register('principalName')}
          />
        </FormField>

        <FormField
          label="Dirección"
          optional
          htmlFor="contact-address"
          error={errors.address?.message}
        >
          <Input id="contact-address" aria-invalid={!!errors.address} {...register('address')} />
        </FormField>

        <div className="flex flex-wrap items-start gap-4 *:min-w-0 *:flex-[1_1_220px]">
          <FormField
            label="Teléfono"
            optional
            htmlFor="contact-phone"
            error={errors.phone?.message}
          >
            <Input
              id="contact-phone"
              type="tel"
              aria-invalid={!!errors.phone}
              {...register('phone')}
            />
          </FormField>
          <FormField
            label="Correo de contacto"
            optional
            htmlFor="contact-email"
            error={errors.email?.message}
          >
            <Input
              id="contact-email"
              type="email"
              aria-invalid={!!errors.email}
              {...register('email')}
            />
          </FormField>
        </div>

        <FormField
          label="Sitio web"
          optional
          htmlFor="contact-website"
          hint="Si dejas un campo vacío, se borra ese dato."
          error={errors.website?.message}
        >
          <Input
            id="contact-website"
            type="url"
            aria-invalid={!!errors.website}
            {...register('website')}
          />
        </FormField>

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" size="lg" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="accent" size="lg" disabled={update.isPending}>
            <Check aria-hidden="true" />
            {update.isPending ? 'Guardando…' : 'Guardar cambios'}
          </Button>
        </div>
      </form>
    </SchoolDialog>
  );
}
