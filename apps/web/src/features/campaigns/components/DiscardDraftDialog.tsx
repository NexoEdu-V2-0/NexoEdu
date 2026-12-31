import type { CampaignDetail } from '@nexoedu/shared';
import { Trash2, X } from 'lucide-react';
import { useNavigate } from 'react-router';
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
import { useDiscardCampaign } from '../api';
import { campaignsPath } from '../campaigns.rules';

/** Propiedades del diálogo "Descartar borrador". */
export interface DiscardDraftDialogProps {
  campaign: CampaignDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Confirma el borrado definitivo de un borrador y vuelve a la lista. */
export function DiscardDraftDialog({ campaign, open, onOpenChange }: DiscardDraftDialogProps) {
  const discard = useDiscardCampaign(campaign.origin, campaign.id);
  const navigate = useNavigate();

  async function confirm() {
    try {
      await discard.mutateAsync();
      toast.success('Borrador descartado');
      // Reemplaza en el historial: con "atrás" no se vuelve a una campaña que ya no existe.
      navigate(campaignsPath(campaign.origin), { replace: true });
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
              ¿Descartar el borrador?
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
          Se elimina con su imagen y no se puede recuperar. Ningún estudiante llegó a verlo.
        </Callout>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            size="lg"
            disabled={discard.isPending || discard.isSuccess}
            onClick={confirm}
          >
            <Trash2 aria-hidden="true" />
            {discard.isPending ? 'Descartando…' : 'Descartar borrador'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
