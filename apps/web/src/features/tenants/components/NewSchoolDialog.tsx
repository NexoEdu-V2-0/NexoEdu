import { zodResolver } from '@hookform/resolvers/zod';
import type { CreateTenantRequest } from '@nexoedu/shared';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogs } from '@/features/catalogs/api';
import { neighborhoodsByLocality } from '@/features/catalogs/catalogs.rules';
import { useCreateTenant } from '@/features/tenants/api';
import { SchoolLogoField } from '@/features/tenants/components/SchoolLogoField';
import { useLogoSupport, useUploadTenantLogo } from '@/features/tenants/logo';
import { createTenantSchema } from '@/features/tenants/schema';
import { toastApiError } from '@/lib/api/errors';

/** Propiedades del diálogo para registrar un colegio. */
export interface NewSchoolDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Diálogo modal para registrar un colegio desde la lista (`/superadmin/schools`).
 * Al guardar lleva al detalle del colegio recién creado.
 */
export function NewSchoolDialog({ open, onOpenChange }: NewSchoolDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="rounded-2xl text-[15px] sm:max-w-[540px]">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <DialogTitle className="font-brand text-[22px] font-semibold text-baq-blue-600">
              Registrar colegio
            </DialogTitle>
            <DialogDescription className="mt-1.5 text-[15px] text-text-secondary">
              Al guardarlo preparamos su espacio y le enviamos la invitación al administrador.
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Cerrar"
            render={<Button variant="ghost" size="icon-lg" className="-mt-1 -mr-2" />}
          >
            <X aria-hidden="true" />
          </DialogClose>
        </div>
        <NewSchoolForm onCancel={() => onOpenChange(false)} onSuccess={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Propiedades del formulario de alta de colegio. */
export interface NewSchoolFormProps {
  onCancel?: () => void;
  onSuccess?: () => void;
}

/**
 * Formulario de registro de colegio compartido entre el diálogo y la ruta `/superadmin/schools/new`.
 */
export function NewSchoolForm({ onCancel, onSuccess }: NewSchoolFormProps) {
  const navigate = useNavigate();
  const catalogs = useCatalogs();
  const createTenant = useCreateTenant();
  const logoSupported = useLogoSupport();
  const uploadLogo = useUploadTenantLogo();
  const [logo, setLogo] = useState<File | null>(null);
  // La localidad no viaja a la API (sale del barrio); solo sirve para filtrar barrios.
  const [localityId, setLocalityId] = useState<number | null>(null);

  const {
    register,
    control,
    handleSubmit,
    resetField,
    formState: { errors, isSubmitting },
  } = useForm<CreateTenantRequest>({ resolver: zodResolver(createTenantSchema) });

  useEffect(() => {
    if (catalogs.error) toastApiError(catalogs.error);
  }, [catalogs.error]);

  const neighborhoods = neighborhoodsByLocality(catalogs.data?.neighborhoods ?? [], localityId);

  function handleLocalityChange(value: string) {
    setLocalityId(value ? Number(value) : null);
    // Si cambian de localidad, el barrio elegido antes ya no aplica.
    resetField('neighborhoodId');
  }

  async function onSubmit(values: CreateTenantRequest) {
    try {
      const tenant = await createTenant.mutateAsync(values);
      toast.success('Colegio registrado; preparando su espacio…');
      if (logo) {
        // El colegio ya existe: si el logo falla, se avisa y se sigue al detalle.
        await uploadLogo
          .mutateAsync({ tenantId: tenant.id, file: logo })
          .catch(() => toast.error('No se pudo subir el logo. Súbelo desde «Editar datos».'));
      }
      onSuccess?.();
      navigate(`/superadmin/schools/${tenant.id}`);
    } catch (error) {
      // Aquí cae, por ejemplo, el 409 de un DANE que ya existe.
      toastApiError(error);
    }
  }

  if (catalogs.isPending) {
    return (
      <div className="flex flex-col gap-4" aria-label="Cargando formulario">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  if (catalogs.isError) {
    return (
      <p className="text-sm text-muted-foreground">
        No pudimos cargar las localidades y barrios. Recarga la página para intentarlo de nuevo.
      </p>
    );
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormField label="Nombre del colegio" htmlFor="name" error={errors.name?.message}>
        <Input id="name" aria-invalid={!!errors.name} {...register('name')} />
      </FormField>

      <FormField
        label="Código DANE"
        htmlFor="daneCode"
        hint="12 dígitos, sin espacios."
        error={errors.daneCode?.message}
      >
        <Input
          id="daneCode"
          inputMode="numeric"
          maxLength={12}
          aria-invalid={!!errors.daneCode}
          {...register('daneCode')}
        />
      </FormField>

      <FormField label="Localidad" htmlFor="localityId">
        <Controller
          control={control}
          name="neighborhoodId"
          render={() => (
            <Select
              value={localityId ? String(localityId) : ''}
              onValueChange={(value) => handleLocalityChange(value ?? '')}
            >
              <SelectTrigger id="localityId" className="w-full">
                <SelectValue>
                  {localityId
                    ? (catalogs.data.localities.find((l) => l.id === localityId)?.name ??
                      'Elige una localidad')
                    : 'Elige una localidad'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {catalogs.data.localities.map((locality) => (
                  <SelectItem key={locality.id} value={String(locality.id)}>
                    {locality.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </FormField>

      <FormField
        label="Barrio"
        htmlFor="neighborhoodId"
        hint={localityId == null ? 'Primero elige la localidad.' : undefined}
        error={errors.neighborhoodId?.message}
      >
        <Controller
          control={control}
          name="neighborhoodId"
          render={({ field }) => (
            <Select
              value={field.value ? String(field.value) : ''}
              onValueChange={(value) => field.onChange(value ? Number(value) : undefined)}
              disabled={localityId == null}
            >
              <SelectTrigger
                id="neighborhoodId"
                className="w-full"
                aria-invalid={!!errors.neighborhoodId}
              >
                <SelectValue>
                  {field.value
                    ? (neighborhoods.find((n) => n.id === field.value)?.name ?? 'Elige un barrio')
                    : 'Elige un barrio'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {neighborhoods.map((neighborhood) => (
                  <SelectItem key={neighborhood.id} value={String(neighborhood.id)}>
                    {neighborhood.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </FormField>

      <FormField
        label="Correo del administrador"
        htmlFor="adminEmail"
        hint="Le llega la invitación para activar su cuenta."
        error={errors.adminEmail?.message}
      >
        <Input
          id="adminEmail"
          type="email"
          autoComplete="off"
          aria-invalid={!!errors.adminEmail}
          {...register('adminEmail')}
        />
      </FormField>

      {logoSupported ? <SchoolLogoField file={logo} onChange={setLogo} /> : null}

      <div className="flex flex-wrap justify-end gap-2 pt-2">
        {onCancel ? (
          <Button type="button" variant="outline" size="lg" onClick={onCancel}>
            Cancelar
          </Button>
        ) : null}
        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting ? 'Registrando…' : 'Registrar colegio'}
        </Button>
      </div>
    </form>
  );
}
