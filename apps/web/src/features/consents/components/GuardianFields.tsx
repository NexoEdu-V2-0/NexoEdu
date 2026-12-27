import type { ConsentGuardian } from '@nexoedu/shared';
import { Controller, useFormContext } from 'react-hook-form';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { SectionCard } from '@/components/ui/section-card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCatalogs } from '@/features/catalogs/api';

/**
 * Datos del acudiente de un menor, nunca precargados. Los usan la autorización de
 * datos y "Mis trámites": va dentro de un `FormProvider` cuyo formulario tenga `guardian`.
 *
 * @param description Para qué se piden los datos.
 */
export function GuardianFields({ description }: { description: string }) {
  const catalogs = useCatalogs();
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<{ guardian: ConsentGuardian }>();
  const guardianErrors = errors.guardian;

  return (
    <SectionCard title="Datos del acudiente" description={description}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Nombre completo"
          htmlFor="guardian-name"
          required
          error={guardianErrors?.fullName?.message}
        >
          <Input
            id="guardian-name"
            autoComplete="off"
            aria-invalid={!!guardianErrors?.fullName}
            {...register('guardian.fullName')}
          />
        </FormField>
        <FormField
          label="Tipo de documento"
          htmlFor="guardian-doc-type"
          required
          error={guardianErrors?.documentTypeCode?.message}
        >
          <Controller
            control={control}
            name="guardian.documentTypeCode"
            render={({ field }) => (
              <Select
                value={field.value ?? ''}
                onValueChange={(value) => field.onChange(value ?? '')}
                disabled={catalogs.isPending}
              >
                <SelectTrigger
                  id="guardian-doc-type"
                  className="w-full"
                  aria-invalid={!!guardianErrors?.documentTypeCode}
                >
                  <SelectValue>
                    {field.value
                      ? (catalogs.data?.documentTypes.find((t) => t.code === field.value)?.name ??
                        'Elige un tipo')
                      : 'Elige un tipo'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {catalogs.data?.documentTypes.map((type) => (
                    <SelectItem key={type.code} value={type.code}>
                      {type.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </FormField>
        <FormField
          label="Número de documento"
          htmlFor="guardian-doc-number"
          required
          hint="Solo números y letras, sin puntos ni espacios."
          error={guardianErrors?.documentNumber?.message}
        >
          <Input
            id="guardian-doc-number"
            autoComplete="off"
            aria-invalid={!!guardianErrors?.documentNumber}
            {...register('guardian.documentNumber')}
          />
        </FormField>
        <FormField
          label="Parentesco"
          htmlFor="guardian-relationship"
          required
          hint="Por ejemplo: madre, padre, abuela, tío."
          error={guardianErrors?.relationship?.message}
        >
          <Input
            id="guardian-relationship"
            autoComplete="off"
            aria-invalid={!!guardianErrors?.relationship}
            {...register('guardian.relationship')}
          />
        </FormField>
      </div>
    </SectionCard>
  );
}
