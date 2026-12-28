import { CampaignStatus, type CampaignDetail } from '@nexoedu/shared';
import { CircleStop, X } from 'lucide-react';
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
import { toastApiError } from '@/lib/api/errors';
import { useUpdateCampaign } from '../api';

/** Propiedades del diálogo "Finalizar campaña". */
export interface FinishCampaignDialogProps {
  campaign: CampaignDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Confirma el cierre de una campaña antes de que llegue su fecha final. */
export function FinishCampaignDialog({ campaign, open, onOpenChange }: FinishCampaignDialogProps) {
  const update = useUpdateCampaign(campaign.origin, campaign.id);

  async function finish() {
    try {
      await update.mutateAsync([{ status: CampaignStatus.CLOSED }]);
      toast.success('Campaña finalizada');
      onOpenChange(false);
    } catch (error) {
      toastApiError(error);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="rounded-2xl text-[15px] sm:max-w-[480px]">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <DialogTitle className="font-brand text-[22px] leading-tight font-semibold text-baq-blue-600">
              ¿Finalizar la campaña?
            </DialogTitle>
            <DialogDescription className="mt-1.5 text-[15px] wrap-anywhere text-text-secondary">
              {campaign.title}
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Cerrar"
            render={<Button variant="ghost" size="icon-lg" className="-mt-1 -mr-2" />}
          >
            <X aria-hidden="true" />
          </DialogClose>
        </div>
        <Callout tone="warning">
          Los estudiantes ya no podrán inscribirse ni actualizar sus datos en ella. Puedes reabrirla
          después con una nueva fecha de cierre.
        </Callout>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button variant="destructive" size="lg" disabled={update.isPending} onClick={finish}>
            <CircleStop aria-hidden="true" />
            {update.isPending ? 'Finalizando…' : 'Finalizar campaña'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
