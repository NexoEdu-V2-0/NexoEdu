import { zodResolver } from '@hookform/resolvers/zod';
import type { CatalogsResponse, StudentDetail } from '@nexoedu/shared';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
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
import { neighborhoodsByLocality } from '@/features/catalogs/catalogs.rules';
import { useUpdatePersonalData } from '@/features/students/api';
import { personalDataSchema } from '@/features/students/schema';
import {
  buildPersonalUpdate,
  fieldErrorsFrom,
  toPersonalForm,
  type PersonalFormValues,
} from '@/features/students/students.rules';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';

/** Tarjeta de la ficha que se corrige. También es el valor de `?edit=` en la página. */
export type PersonalSection = 'personal' | 'contact' | 'residence';

const TITLES: Record<PersonalSection, string> = {
  personal: 'Editar datos personales',
  contact: 'Editar contacto',
  residence: 'Editar residencia',
};

/** Propiedades del diálogo de datos personales. */
export interface EditPersonalDialogProps {
  section: PersonalSection;
  student: StudentDetail;
  catalogs: CatalogsResponse;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Corrige los datos de una tarjeta de la ficha: personales, contacto o residencia
 * (HU-103F). El correo solo se puede cambiar mientras el estudiante no haya
 * activado su cuenta.
 */
export function EditPersonalDialog({ open, onOpenChange, ...props }: EditPersonalDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="rounded-2xl text-[15px] sm:max-w-[640px]">
        {/* El formulario se monta al abrir, así siempre parte de los datos actuales. */}
        <PersonalForm {...props} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function PersonalForm({
  section,
  student,
  catalogs,
  onClose,
}: Pick<EditPersonalDialogProps, 'section' | 'student' | 'catalogs'> & { onClose: () => void }) {
  const update = useUpdatePersonalData(student.id);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    formState: { errors },
  } = useForm<PersonalFormValues>({
    resolver: zodResolver(personalDataSchema(student)),
    defaultValues: toPersonalForm(student),
  });
  const localityId = useWatch({ control, name: 'localityId' });

  async function onSubmit(values: PersonalFormValues) {
    const changes = buildPersonalUpdate(student, values);
    if (!changes) {
      onClose();
      return;
    }
    try {
      await update.mutateAsync(changes);
      toast.success('Cambios guardados', {
        description: changes.email ? `Se envió la invitación a ${changes.email}` : undefined,
      });
      onClose();
    } catch (error) {
      showErrors(error);
    }
  }

  /** Pone cada error de la API junto a su campo; lo que no tenga campo sale en un toast. */
  function showErrors(error: unknown) {
    const fields = error instanceof ApiError ? fieldErrorsFrom(error.details) : [];
    if (fields.length === 0) toastApiError(error);
    for (const { field, message } of fields) {
      setError(field as keyof PersonalFormValues, { message }, { shouldFocus: true });
    }
  }

  return (
    <>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <DialogTitle className="font-brand text-[22px] font-semibold text-baq-blue-600">
            {TITLES[section]}
          </DialogTitle>
          <DialogDescription className="mt-1.5 text-[15px] text-text-secondary">
            {student.firstNames} {student.lastNames} · {student.documentTypeCode}{' '}
            {student.documentNumber}
          </DialogDescription>
        </div>
        <DialogClose
          aria-label="Cerrar"
          render={<Button variant="ghost" size="icon-lg" className="-mt-1 -mr-2" />}
        >
          <X aria-hidden="true" />
        </DialogClose>
      </div>

      <form className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)} noValidate>
        {section === 'personal' ? (
          <FieldGrid>
            <FormField
              label="Tipo de documento"
              htmlFor="edit-document-type"
              error={errors.documentTypeCode?.message}
            >
              <Controller
                control={control}
                name="documentTypeCode"
                render={({ field }) => (
                  <OptionSelect
                    id="edit-document-type"
                    value={field.value}
                    options={toOptions(catalogs.documentTypes)}
                    invalid={!!errors.documentTypeCode}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>
            <FormField
              label="Número de documento"
              htmlFor="edit-document-number"
              error={errors.documentNumber?.message}
            >
              <Input
                id="edit-document-number"
                autoComplete="off"
                aria-invalid={!!errors.documentNumber}
                {...register('documentNumber')}
              />
            </FormField>
            <FormField
              label="Nombres"
              htmlFor="edit-first-names"
              error={errors.firstNames?.message}
            >
              <Input
                id="edit-first-names"
                autoComplete="off"
                aria-invalid={!!errors.firstNames}
                {...register('firstNames')}
              />
            </FormField>
            <FormField
              label="Apellidos"
              htmlFor="edit-last-names"
              error={errors.lastNames?.message}
            >
              <Input
                id="edit-last-names"
                autoComplete="off"
                aria-invalid={!!errors.lastNames}
                {...register('lastNames')}
              />
            </FormField>
            <FormField
              label="Fecha de nacimiento"
              htmlFor="edit-birth-date"
              error={errors.birthDate?.message}
            >
              <Input
                id="edit-birth-date"
                type="date"
                aria-invalid={!!errors.birthDate}
                {...register('birthDate')}
              />
            </FormField>
            <FormField label="Género" htmlFor="edit-gender" error={errors.genderCode?.message}>
              <Controller
                control={control}
                name="genderCode"
                render={({ field }) => (
                  <OptionSelect
                    id="edit-gender"
                    value={field.value}
                    options={toOptions(catalogs.genders)}
                    invalid={!!errors.genderCode}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>
          </FieldGrid>
        ) : null}

        {section === 'contact' ? (
          <FieldGrid>
            <div className="sm:col-span-2">
              <FormField
                label="Correo electrónico"
                htmlFor="edit-email"
                hint={
                  student.pendingActivation
                    ? 'Si lo cambias, el enlace anterior deja de servir y enviamos otra invitación.'
                    : 'No se puede cambiar porque el estudiante ya activó su cuenta con este correo.'
                }
                error={errors.email?.message}
              >
                <Input
                  id="edit-email"
                  type="email"
                  autoComplete="off"
                  readOnly={!student.pendingActivation}
                  className="read-only:bg-muted read-only:text-text-muted"
                  aria-invalid={!!errors.email}
                  {...register('email')}
                />
              </FormField>
            </div>
            <FormField label="Teléfono" optional htmlFor="edit-phone" error={errors.phone?.message}>
              <Input id="edit-phone" type="tel" autoComplete="off" {...register('phone')} />
            </FormField>
            <FormField
              label="Dirección"
              optional
              htmlFor="edit-address"
              error={errors.address?.message}
            >
              <Input id="edit-address" autoComplete="off" {...register('address')} />
            </FormField>
          </FieldGrid>
        ) : null}

        {section === 'residence' ? (
          <FieldGrid>
            <FormField label="Localidad" htmlFor="edit-locality" error={errors.localityId?.message}>
              <Controller
                control={control}
                name="localityId"
                render={({ field }) => (
                  <OptionSelect
                    id="edit-locality"
                    value={String(field.value)}
                    options={toOptions(catalogs.localities)}
                    invalid={!!errors.localityId}
                    onChange={(value) => {
                      field.onChange(Number(value));
                      // El barrio elegido antes es de otra localidad: 0 obliga a escoger uno.
                      setValue('neighborhoodId', 0);
                    }}
                  />
                )}
              />
            </FormField>
            <FormField
              label="Barrio"
              htmlFor="edit-neighborhood"
              error={errors.neighborhoodId?.message}
            >
              <Controller
                control={control}
                name="neighborhoodId"
                render={({ field }) => (
                  <OptionSelect
                    id="edit-neighborhood"
                    value={field.value ? String(field.value) : ''}
                    options={toOptions(neighborhoodsByLocality(catalogs.neighborhoods, localityId))}
                    placeholder="Elige un barrio"
                    invalid={!!errors.neighborhoodId}
                    onChange={(value) => field.onChange(Number(value))}
                  />
                )}
              />
            </FormField>
          </FieldGrid>
        ) : null}

        <p className="text-[13px] text-text-muted">
          Cada cambio queda en el historial del estudiante.
        </p>

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" size="lg" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" size="lg" disabled={update.isPending}>
            {update.isPending ? 'Guardando…' : 'Guardar cambios'}
          </Button>
        </div>
      </form>
    </>
  );
}

/** Campos en dos columnas (una en el celular). */
function FieldGrid({ children }: { children: ReactNode }) {
  return <div className="grid items-start gap-4 *:min-w-0 sm:grid-cols-2">{children}</div>;
}

interface Option {
  value: string;
  label: string;
}

/** Opciones de un catálogo: unos se identifican por código y otros por id. */
function toOptions(items: ({ code: string; name: string } & { id?: number })[]): Option[] {
  return items.map((item) => ({ value: String(item.id ?? item.code), label: item.name }));
}

function OptionSelect({
  id,
  value,
  options,
  placeholder = 'Elige una opción',
  invalid,
  onChange,
}: {
  id: string;
  value: string;
  options: Option[];
  placeholder?: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next);
      }}
    >
      <SelectTrigger id={id} className="w-full" aria-invalid={invalid}>
        <SelectValue>
          {options.find((option) => option.value === value)?.label ?? placeholder}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
