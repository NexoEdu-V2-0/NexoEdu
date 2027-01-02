import { currentStageIndex, MAX_CAMPAIGN_STAGES, type CampaignDetail } from '@nexoedu/shared';
import { Lock, Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { CheckboxField } from '@/components/ui/checkbox';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { SectionCard } from '@/components/ui/section-card';
import { Textarea } from '@/components/ui/textarea';
import type { CampaignFormValues } from '../campaign-form.rules';
import { DEFAULT_STAGES, EMPTY_STAGE } from '../stages.rules';

/**
 * Etapas de la campaña en el formulario. Sin marcar la casilla la campaña queda
 * como siempre: inscribirse, actualizar los datos y listo.
 */
export function StagesSection({
  campaign,
  locked,
}: {
  campaign?: CampaignDetail;
  /** La campaña ya empezó: lo que los inscritos ya vieron no se quita ni se renombra. */
  locked: boolean;
}) {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<CampaignFormValues>();
  const { fields, insert, remove, replace } = useFieldArray({ control, name: 'stages' });
  const startedCount = locked && campaign ? currentStageIndex(campaign.stages) + 1 : 0;
  const last = fields.length - 1;
  // En la última etapa ya no hay dónde poner otra.
  const canAdd = fields.length < MAX_CAMPAIGN_STAGES && startedCount < fields.length;

  return (
    <SectionCard
      title="Seguimiento por etapas"
      description="Actívalo si después de inscribirse pasa algo más: una revisión, una feria, una postulación."
    >
      <CheckboxField
        label="Esta campaña tiene etapas"
        hint={
          startedCount > 0
            ? 'La campaña ya empezó: no se le pueden quitar.'
            : 'El estudiante verá en qué va desde Mis inscripciones.'
        }
        checked={fields.length > 0}
        disabled={startedCount > 0}
        onChange={(event) => replace(event.target.checked ? DEFAULT_STAGES : [])}
      />
      {errors.stages?.message ? (
        <p role="alert" className="text-[13px] text-danger-700">
          {errors.stages.message}
        </p>
      ) : null}
      {fields.length > 0 ? (
        <>
          <ol className="flex flex-col gap-3">
            {fields.map((field, index) => {
              const fixed = index === 0 || index === last;
              const frozen = fixed || index < startedCount;
              const error = errors.stages?.[index];
              return (
                <li
                  key={field.id}
                  className="flex flex-col gap-3 rounded-xl border border-border-subtle p-4"
                >
                  <div className="flex min-h-8 items-center gap-3">
                    <span className="flex-1 font-semibold text-baq-blue-600">
                      Etapa {index + 1}
                      {fixed ? `: ${field.name}` : ''}
                    </span>
                    {frozen ? (
                      <Lock className="size-4 text-text-muted" aria-hidden="true" />
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-lg"
                        aria-label={`Quitar la etapa ${index + 1}`}
                        onClick={() => remove(index)}
                      >
                        <Trash2 className="text-danger-700" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                  {fixed ? null : (
                    <FormField
                      label="Nombre"
                      required
                      htmlFor={`stage-${index}-name`}
                      error={error?.name?.message}
                    >
                      <Input
                        id={`stage-${index}-name`}
                        autoComplete="off"
                        placeholder="Revisión de inscritos"
                        readOnly={frozen}
                        aria-required="true"
                        aria-invalid={!!error?.name}
                        className={frozen ? 'bg-bg-subtle text-text-muted' : undefined}
                        {...register(`stages.${index}.name`)}
                      />
                    </FormField>
                  )}
                  {index === 0 ? (
                    <p className="text-sm text-text-muted">
                      Va desde el inicio hasta el cierre de la campaña.
                    </p>
                  ) : (
                    <FormField
                      label="Fecha estimada de fin"
                      optional
                      htmlFor={`stage-${index}-end`}
                    >
                      <Input
                        id={`stage-${index}-end`}
                        type="date"
                        className="sm:w-56"
                        {...register(`stages.${index}.estimatedEndDate`)}
                      />
                    </FormField>
                  )}
                  <FormField
                    label="Mensaje para los inscritos"
                    optional
                    htmlFor={`stage-${index}-message`}
                    hint={index === 0 ? undefined : 'Lo puedes cambiar cuando empiece la etapa.'}
                    error={error?.message?.message}
                  >
                    <Textarea
                      id={`stage-${index}-message`}
                      rows={2}
                      aria-invalid={!!error?.message}
                      {...register(`stages.${index}.message`)}
                    />
                  </FormField>
                </li>
              );
            })}
          </ol>
          {canAdd ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="sm:w-fit"
              // Siempre entra antes del cierre, que va de último.
              onClick={() => insert(last, EMPTY_STAGE)}
            >
              <Plus aria-hidden="true" />
              Agregar etapa
            </Button>
          ) : null}
          <p className="text-[13px] text-text-muted">
            Entre 2 y 6 etapas. La primera y la última son fijas.
          </p>
          <Callout tone="info" title="¿Se entregan documentos en otra parte?">
            Escribe en la etapa cuáles son, dónde se entregan y dónde se consulta el estado. NexoEdu
            no sabe si llegaron.
          </Callout>
        </>
      ) : null}
    </SectionCard>
  );
}
