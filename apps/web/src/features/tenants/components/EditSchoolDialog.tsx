import { zodResolver } from '@hookform/resolvers/zod';
import type { CatalogsResponse, TenantDetail } from '@nexoedu/shared';
import { Check, X } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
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
import { fieldErrorsFrom } from '@/features/students/students.rules';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';
import { useUpdateTenant } from '../api';
import { schoolFormSchema } from '../schema';
import { buildSchoolUpdate, toSchoolForm, type SchoolFormValues } from '../tenants.rules';

/** Propiedades de {@link EditSchoolDialog}. */
export interface EditSchoolDialogProps {
  school: TenantDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Diálogo "Editar datos del colegio" (HU-25F, vista ColEditar). El DANE no se cambia. */
export function EditSchoolDialog({ school, open, onOpenChange }: EditSchoolDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="rounded-2xl text-[15px] sm:max-w-[560px]">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <DialogTitle className="font-brand text-[22px] font-semibold text-baq-blue-600">
              Editar datos de la institución
            </DialogTitle>
            <DialogDescription className="mt-1.5 text-[15px] text-text-secondary">
              Los cambios quedan en la auditoría.
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Cerrar"
            render={<Button variant="ghost" size="icon-lg" className="-mt-1 -mr-2" />}
          >
            <X aria-hidden="true" />
          </DialogClose>
        </div>
        {/* Se monta al abrir, así siempre parte de los datos actuales. */}
        <EditSchoolContent school={school} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function EditSchoolContent({ school, onClose }: { school: TenantDetail; onClose: () => void }) {
  const catalogs = useCatalogs();
  if (catalogs.data) {
    return <EditSchoolForm school={school} catalogs={catalogs.data} onClose={onClose} />;
  }
  if (catalogs.isError) {
    return (
      <EmptyState
        title="No pudimos cargar los barrios"
        description="Revisa tu conexión e intenta de nuevo."
        action={
          <Button variant="outline" size="lg" onClick={() => void catalogs.refetch()}>
            Reintentar
          </Button>
        }
      />
    );
  }
  return <Skeleton className="h-72 w-full" aria-label="Cargando formulario" />;
}

function EditSchoolForm({
  school,
  catalogs,
  onClose,
}: {
  school: TenantDetail;
  catalogs: CatalogsResponse;
  onClose: () => void;
}) {
  const update = useUpdateTenant(school.id);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitted },
  } = useForm<SchoolFormValues>({
    resolver: zodResolver(schoolFormSchema),
    defaultValues: toSchoolForm(school),
  });
  const neighborhoodId = useWatch({ control, name: 'neighborhoodId' });
  const neighborhood = catalogs.neighborhoods.find((item) => item.id === neighborhoodId);
  // El barrio actual puede ya no estar en el catálogo; ahí sirven los datos del colegio.
  const localityName =
    catalogs.localities.find((item) => item.id === neighborhood?.localityId)?.name ??
    school.locality.name;

  async function onSubmit(values: SchoolFormValues) {
    const changes = buildSchoolUpdate(school, values);
    if (!changes) {
      onClose();
      return;
    }
    try {
      await update.mutateAsync(changes);
      toast.success('Datos de la institución actualizados');
      onClose();
    } catch (error) {
      const details = error instanceof ApiError ? fieldErrorsFrom(error.details) : [];
      const known = details.filter(({ field }) => field in values);
      for (const { field, message } of known) {
        setError(field as keyof SchoolFormValues, { message });
      }
      if (known.length === 0) toastApiError(error);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
      {isSubmitted && Object.keys(errors).length > 0 ? (
        <Callout tone="danger" title="No se pudo guardar.">
          Revisa los campos marcados en rojo.
        </Callout>
      ) : null}

      <FormField
        label="Nombre de la institución"
        required
        htmlFor="school-name"
        error={errors.name?.message}
      >
        <Input
          id="school-name"
          aria-required="true"
          aria-invalid={!!errors.name}
          {...register('name')}
        />
      </FormField>

      <div className="flex flex-wrap items-start gap-4 *:min-w-0 *:flex-[1_1_220px]">
        <FormField
          label="Barrio"
          required
          htmlFor="school-neighborhood"
          hint={`Localidad: ${localityName} (sale del barrio).`}
          error={errors.neighborhoodId?.message}
        >
          <Controller
            control={control}
            name="neighborhoodId"
            render={({ field }) => (
              <Select
                value={String(field.value)}
                onValueChange={(value) => {
                  if (value) field.onChange(Number(value));
                }}
              >
                <SelectTrigger
                  id="school-neighborhood"
                  className="w-full"
                  aria-invalid={!!errors.neighborhoodId}
                >
                  <SelectValue>{neighborhood?.name ?? school.neighborhood.name}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {catalogs.neighborhoods.map((item) => (
                    <SelectItem key={item.id} value={String(item.id)}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </FormField>
        <FormField label="Código DANE" htmlFor="school-dane" hint="No se puede cambiar.">
          {/* Va fuera del formulario: la API rechaza la petición si llega el DANE. */}
          <Input
            id="school-dane"
            readOnly
            value={school.daneCode}
            className="bg-bg-subtle text-text-secondary"
          />
        </FormField>
      </div>

      <FormField
        label="Rector(a)"
        optional
        htmlFor="school-principal"
        error={errors.principalName?.message}
      >
        <Input
          id="school-principal"
          aria-invalid={!!errors.principalName}
          {...register('principalName')}
        />
      </FormField>

      <FormField
        label="Dirección"
        optional
        htmlFor="school-address"
        error={errors.address?.message}
      >
        <Input id="school-address" aria-invalid={!!errors.address} {...register('address')} />
      </FormField>

      <div className="flex flex-wrap items-start gap-4 *:min-w-0 *:flex-[1_1_220px]">
        <FormField label="Teléfono" optional htmlFor="school-phone" error={errors.phone?.message}>
          <Input
            id="school-phone"
            type="tel"
            aria-invalid={!!errors.phone}
            {...register('phone')}
          />
        </FormField>
        <FormField
          label="Correo de contacto"
          optional
          htmlFor="school-email"
          error={errors.email?.message}
        >
          <Input
            id="school-email"
            type="email"
            aria-invalid={!!errors.email}
            {...register('email')}
          />
        </FormField>
      </div>

      <FormField
        label="Sitio web"
        optional
        htmlFor="school-website"
        hint="Si dejas un campo opcional vacío, se borra ese dato."
        error={errors.website?.message}
      >
        <Input
          id="school-website"
          type="url"
          aria-invalid={!!errors.website}
          {...register('website')}
        />
      </FormField>

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="lg" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" size="lg" disabled={update.isPending}>
          <Check aria-hidden="true" />
          {update.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      </div>
    </form>
  );
}
