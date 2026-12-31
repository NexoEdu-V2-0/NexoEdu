import { zodResolver } from '@hookform/resolvers/zod';
import { Send } from 'lucide-react';
import { Controller, FormProvider, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { SectionCard } from '@/components/ui/section-card';
import { GuardianFields } from '@/features/consents/components/GuardianFields';
import { ApiError } from '@/lib/api/client';
import { useCreateExitRequest } from '../api';
import {
  EMPTY_EXIT_REQUEST_FORM,
  toCreateExitRequest,
  type ExitRequestFormValues,
} from '../exit-requests.rules';
import { exitRequestSchema } from '../exit-requests.schema';
import { ExitKindField } from './ExitKindField';
import { ExitTextField } from './ExitTextField';

/** Propiedades de {@link ExitRequestForm}. */
export interface ExitRequestFormProps {
  /** Si es menor, la solicitud la confirma su acudiente con sus datos. */
  requiresGuardian: boolean;
  onClose: () => void;
}

/** Formulario de "Mis trámites" para pedir el traslado o el retiro. */
export function ExitRequestForm({ requiresGuardian, onClose }: ExitRequestFormProps) {
  const createRequest = useCreateExitRequest();
  const form = useForm<ExitRequestFormValues>({
    resolver: zodResolver(exitRequestSchema(requiresGuardian)),
    defaultValues: EMPTY_EXIT_REQUEST_FORM,
  });
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = form;
  const reason = useWatch({ control, name: 'reason' });

  async function onSubmit(values: ExitRequestFormValues) {
    try {
      await createRequest.mutateAsync(toCreateExitRequest(values, requiresGuardian));
      toast.success('Solicitud enviada a tu institución');
      onClose();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Intenta de nuevo en un momento.';
      setError('root', { message });
    }
  }

  return (
    <FormProvider {...form}>
      <form className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)} noValidate>
        {requiresGuardian ? (
          <Callout tone="warning">
            Como eres menor de edad, tu <strong>madre, padre o acudiente</strong> debe confirmar la
            solicitud con sus datos.
          </Callout>
        ) : null}
        {errors.root ? (
          <Callout tone="danger" title="No pudimos enviar la solicitud.">
            {errors.root.message}
          </Callout>
        ) : null}

        <SectionCard
          title="Solicitar traslado o retiro"
          description="Tu institución la revisa y te responde. Mientras tanto sigues activo."
        >
          <Controller
            control={control}
            name="kind"
            render={({ field }) => <ExitKindField value={field.value} onChange={field.onChange} />}
          />
          <ExitTextField
            id="exit-reason"
            label="Motivo"
            hint="Cuéntale a tu institución por qué lo pides."
            error={errors.reason?.message}
            count={reason.length}
            {...register('reason')}
          />
        </SectionCard>

        {requiresGuardian ? <GuardianFields description="Quien confirma esta solicitud." /> : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" size="lg" onClick={onClose}>
            Volver
          </Button>
          <Button type="submit" variant="accent" size="lg" disabled={isSubmitting}>
            <Send aria-hidden="true" />
            {isSubmitting ? 'Enviando…' : 'Enviar solicitud'}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
