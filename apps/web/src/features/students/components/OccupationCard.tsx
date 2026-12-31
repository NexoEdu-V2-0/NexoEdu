import { zodResolver } from '@hookform/resolvers/zod';
import { OccupationStatus, type StudentDetail } from '@nexoedu/shared';
import { Check } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { SectionCard } from '@/components/ui/section-card';
import { SuccessConfirmation } from '@/components/ui/success-confirmation';
import { toBogotaDay } from '@/features/campaigns/campaigns.rules';
import { RadioCards } from '@/features/campaigns/components/RadioCards';
import { OCCUPATION_OPTIONS } from '@/features/my-campaigns/campaign-data.rules';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';
import { useUpdateOccupation } from '../api';
import {
  OCCUPATION_PLACE_MAX,
  occupationPairs,
  occupationSchema,
  toOccupationForm,
  toOccupationRequest,
  type OccupationForm,
} from '../occupation.rules';
import { fieldErrorsFrom } from '../students.rules';

/**
 * Tarjeta "Mi ocupación" del perfil (HU-35F). Solo se pinta para egresados: a los
 * demás la API les responde 403.
 */
export function OccupationCard({ student }: { student: StudentDetail }) {
  const update = useUpdateOccupation();
  // Cómo estaban los datos antes de guardar; mientras tenga valor se ve la confirmación.
  const [before, setBefore] = useState<StudentDetail | null>(null);
  const today = toBogotaDay(new Date());
  const schema = useMemo(() => occupationSchema(today), [today]);
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors, isSubmitted },
  } = useForm<OccupationForm>({
    resolver: zodResolver(schema),
    defaultValues: toOccupationForm(student),
  });
  const values = useWatch({ control });
  const status = values.status ?? '';

  function changeStatus(value: OccupationStatus) {
    // Lo escrito en la pareja que se esconde se conserva por si vuelve a elegirla.
    setValue('status', value, { shouldDirty: true, shouldValidate: isSubmitted });
  }

  async function onSubmit(values: OccupationForm) {
    if (values.status === '') return;
    try {
      const updated = await update.mutateAsync(toOccupationRequest(values.status, values));
      reset(toOccupationForm(updated));
      setBefore(student);
    } catch (error) {
      const details = error instanceof ApiError ? fieldErrorsFrom(error.details) : [];
      const known = details.filter(({ field }) => field in values);
      for (const { field, message } of known) {
        setError(field as keyof OccupationForm, { message });
      }
      if (known.length === 0) toastApiError(error);
    }
  }

  return (
    <SectionCard
      title="Mi ocupación"
      description="Ya te graduaste: cuéntale a tu institución qué haces ahora. Con esto la Secretaría de Educación sabe cuántos egresados estudian o trabajan."
    >
      <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        {isSubmitted && Object.keys(errors).length > 0 ? (
          <Callout tone="danger" title="No se pudo guardar.">
            Revisa los campos marcados en rojo.
          </Callout>
        ) : null}

        <RadioCards
          name="occupation"
          label="¿Qué haces ahora?"
          required
          twoColumns
          options={OCCUPATION_OPTIONS}
          value={status}
          onChange={changeStatus}
          error={errors.status?.message}
        />

        {status === OccupationStatus.NEITHER ? (
          <Callout tone="info">
            Con «Ninguna» no hace falta decir dónde ni desde cuándo. Si después empiezas a estudiar
            o trabajar, vuelve y actualízalo.
          </Callout>
        ) : (
          occupationPairs(status).map(({ place, since, placeLabel, sinceLabel }) => (
            <div
              key={place}
              className="flex flex-wrap items-start gap-4 *:min-w-0 *:flex-[1_1_220px]"
            >
              <FormField
                label={placeLabel}
                optional
                htmlFor={`occupation-${place}`}
                hint={`${(values[place] ?? '').trim().length}/${OCCUPATION_PLACE_MAX} caracteres`}
                error={errors[place]?.message}
              >
                <Input
                  id={`occupation-${place}`}
                  autoComplete="organization"
                  aria-invalid={!!errors[place]}
                  {...register(place)}
                />
              </FormField>
              <FormField
                label={sinceLabel}
                optional
                htmlFor={`occupation-${since}`}
                hint="No puede ser una fecha futura."
                error={errors[since]?.message}
              >
                <Input
                  id={`occupation-${since}`}
                  type="date"
                  max={today}
                  aria-invalid={!!errors[since]}
                  {...register(since)}
                />
              </FormField>
            </div>
          ))
        )}

        <div className="flex justify-end">
          <Button
            type="submit"
            variant="accent"
            size="lg"
            className="w-full sm:w-auto"
            disabled={update.isPending}
          >
            <Check aria-hidden="true" />
            {update.isPending ? 'Guardando…' : 'Guardar ocupación'}
          </Button>
        </div>
      </form>

      {before ? (
        <Dialog open onOpenChange={(open) => (open ? null : setBefore(null))}>
          <DialogContent
            showCloseButton={false}
            className="rounded-2xl text-[15px] sm:max-w-[420px]"
          >
            <SuccessConfirmation
              title={
                <DialogTitle
                  className="text-2xl leading-tight font-semibold text-baq-blue-600"
                  render={<span />}
                >
                  ¡Listo, {student.firstNames.split(' ')[0]}!
                </DialogTitle>
              }
              // `student` ya es la respuesta de la API: el hook la deja en caché.
              freshness={
                student.dataUpdatedAt !== before.dataUpdatedAt
                  ? { before: before.freshness, after: student.freshness }
                  : undefined
              }
              onClose={() => setBefore(null)}
            >
              Guardamos tu ocupación. Gracias por mantener tus datos al día.
            </SuccessConfirmation>
          </DialogContent>
        </Dialog>
      ) : null}
    </SectionCard>
  );
}
