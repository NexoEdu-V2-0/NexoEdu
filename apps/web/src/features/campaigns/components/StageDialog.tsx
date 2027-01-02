import { zodResolver } from '@hookform/resolvers/zod';
import {
  CAMPAIGN_STAGE_MESSAGE_MAX_LENGTH,
  currentStageIndex,
  type CampaignDetail,
} from '@nexoedu/shared';
import { Check, Send, X } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { CheckboxField } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { CharacterCount, Textarea } from '@/components/ui/textarea';
import { toastApiError } from '@/lib/api/errors';
import { useAdvanceStage, useUpdateCampaign } from '../api';
import {
  stageMessageSchema,
  toStageForms,
  toStageInputs,
  type StageMessageForm,
} from '../stages.rules';

/** Propiedades del diálogo de una etapa. */
export interface StageDialogProps {
  campaign: CampaignDetail;
  /** `advance` empieza la etapa siguiente y avisa; `edit` corrige la actual sin avisar. */
  mode: 'advance' | 'edit';
  onClose: () => void;
}

/** Pide el mensaje de la etapa, para pasar a la siguiente o corregir la actual. */
export function StageDialog({ campaign, mode, onClose }: StageDialogProps) {
  const advance = useAdvanceStage(campaign.origin, campaign.id);
  const update = useUpdateCampaign(campaign.origin, campaign.id);
  const advancing = mode === 'advance';
  const current = currentStageIndex(campaign.stages);
  const index = advancing ? current + 1 : current;
  const stages = toStageForms(campaign.stages);
  const stage = stages[index]!;

  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<StageMessageForm>({
    resolver: zodResolver(stageMessageSchema),
    defaultValues: {
      message: stage.message,
      link: stage.link,
      estimatedEndDate: stage.estimatedEndDate,
      sendEmail: false,
    },
  });
  const message = useWatch({ control, name: 'message' });

  async function save({ sendEmail, ...values }: StageMessageForm) {
    try {
      if (advancing) {
        await advance.mutateAsync({
          fromStage: current,
          message: values.message,
          link: values.link || null,
          estimatedEndDate: values.estimatedEndDate || null,
          sendEmail,
        });
      } else {
        const edited = stages.map((item, i) => (i === index ? { ...item, ...values } : item));
        await update.mutateAsync([{ stages: toStageInputs(edited) }]);
      }
      toast.success(
        advancing ? 'Etapa iniciada. Avisamos a los inscritos.' : 'Mensaje actualizado',
      );
      onClose();
    } catch (error) {
      toastApiError(error);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent showCloseButton={false} className="rounded-2xl text-[15px] sm:max-w-[520px]">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <DialogTitle className="font-brand text-[22px] leading-tight font-semibold text-baq-blue-600">
              {advancing ? `Pasar a la etapa ${index + 1}` : 'Cambiar el mensaje actual'}
            </DialogTitle>
            <DialogDescription className="mt-1.5 text-[15px] wrap-anywhere text-text-secondary">
              {stage.name}
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Cerrar"
            render={<Button variant="ghost" size="icon-lg" className="-mt-1 -mr-2" />}
          >
            <X aria-hidden="true" />
          </DialogClose>
        </div>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(save)} noValidate>
          <div className="flex flex-col gap-1.5">
            <FormField
              label="Mensaje para los inscritos"
              required
              htmlFor="stage-message"
              error={errors.message?.message}
            >
              <Textarea
                id="stage-message"
                rows={4}
                aria-required="true"
                aria-invalid={!!errors.message}
                {...register('message')}
              />
            </FormField>
            <div className="flex flex-wrap justify-between gap-x-3 text-[13px] text-text-muted">
              <span>Cuéntales qué pasa ahora y si tienen que hacer algo.</span>
              <CharacterCount count={message.length} max={CAMPAIGN_STAGE_MESSAGE_MAX_LENGTH} />
            </div>
          </div>
          <FormField
            label="Enlace"
            optional
            htmlFor="stage-link"
            hint="Saldrá como un botón en la pantalla del estudiante."
            error={errors.link?.message}
          >
            <Input
              id="stage-link"
              type="url"
              inputMode="url"
              placeholder="https://"
              aria-invalid={!!errors.link}
              {...register('link')}
            />
          </FormField>
          {/* La primera termina con el cierre de la campaña, que se cambia en "Reabrir o extender". */}
          {index > 0 ? (
            <FormField label="Fecha estimada de fin" optional htmlFor="stage-end">
              <Input id="stage-end" type="date" {...register('estimatedEndDate')} />
            </FormField>
          ) : null}
          {advancing ? (
            <>
              <CheckboxField
                label="Enviar también un correo"
                hint="El aviso en NexoEdu siempre les llega a los inscritos."
                {...register('sendEmail')}
              />
              <Callout tone="warning">
                No se puede volver a la etapa anterior, pero sí corregir el mensaje.
              </Callout>
            </>
          ) : (
            <Callout tone="info">
              Los inscritos verán el cambio, pero no reciben otro aviso.
            </Callout>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="accent" size="lg" disabled={isSubmitting}>
              {advancing ? <Send aria-hidden="true" /> : <Check aria-hidden="true" />}
              {isSubmitting
                ? 'Guardando…'
                : advancing
                  ? 'Pasar de etapa y avisar'
                  : 'Guardar mensaje'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
