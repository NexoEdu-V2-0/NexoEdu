import { ErrorCode, type CampaignDetail, type CampaignFollowUp } from '@nexoedu/shared';
import { Send, X } from 'lucide-react';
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
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';
import { useRemindCampaign } from '../api';
import { reminderAudience, reminderSentLabel, tooSoonLabel } from '../reminder.rules';

/** Propiedades del diálogo del recordatorio. */
export interface ReminderDialogProps {
  campaign: CampaignDetail;
  followUp: Pick<CampaignFollowUp, 'missing' | 'enrolled'>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Confirma el recordatorio, que sale por correo y notificación a quienes faltan. */
export function ReminderDialog({ campaign, followUp, open, onOpenChange }: ReminderDialogProps) {
  const remind = useRemindCampaign(campaign.origin, campaign.id);

  function changeOpen(next: boolean) {
    // Al cerrar se borra el aviso de las 24 horas del intento anterior.
    if (!next) remind.reset();
    onOpenChange(next);
  }

  async function send() {
    try {
      const result = await remind.mutateAsync();
      toast.success(reminderSentLabel(result));
      changeOpen(false);
    } catch (error) {
      // El de las 24 horas se explica en el diálogo; los demás salen en un toast.
      if (!isTooSoon(error)) toastApiError(error);
    }
  }

  const tooSoon = isTooSoon(remind.error) ? tooSoonLabel(remind.error.details) : null;

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto rounded-2xl p-6 text-[15px] sm:max-w-[520px]"
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <DialogTitle className="font-brand text-[22px] leading-tight font-semibold text-baq-blue-600">
              ¿Enviar el recordatorio?
            </DialogTitle>
            <DialogDescription className="mt-1.5 text-[15px] wrap-anywhere text-text-secondary">
              Campaña {campaign.title}
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Cerrar"
            render={<Button variant="ghost" size="icon-lg" className="-mt-1 -mr-2" />}
          >
            <X aria-hidden="true" />
          </DialogClose>
        </div>
        {tooSoon ? (
          <div role="alert">
            <Callout tone="danger" title="Ya se envió un recordatorio.">
              {tooSoon}
            </Callout>
          </div>
        ) : (
          <Callout tone="warning">{reminderAudience(followUp)}</Callout>
        )}
        <p className="text-sm leading-normal text-text-muted">
          Solo se puede enviar un recordatorio cada 24 horas por campaña. Si ya lo enviaste hoy,
          verás un aviso con la hora del próximo.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="lg" onClick={() => changeOpen(false)}>
            Cancelar
          </Button>
          <Button
            variant="accent"
            size="lg"
            disabled={remind.isPending || tooSoon !== null}
            onClick={send}
          >
            <Send aria-hidden="true" />
            {remind.isPending ? 'Enviando…' : 'Enviar recordatorio'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function isTooSoon(error: unknown): error is ApiError {
  return error instanceof ApiError && error.code === ErrorCode.REMINDER_TOO_SOON;
}
