import {
  CampaignStatus,
  MAX_OPEN_CAMPAIGNS_PER_SCHOOL,
  type CampaignDetail,
} from '@nexoedu/shared';
import { RotateCcw, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DismissibleCallout } from '@/components/ui/dismissible-callout';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { toastApiError } from '@/lib/api/errors';
import { formatBogotaDate } from '@/lib/dates';
import { useUpdateCampaign } from '../api';
import { endOfBogotaDay, toBogotaDay } from '../campaigns.rules';

/** Propiedades del diálogo "Reabrir o extender". */
export interface ExtendCampaignDialogProps {
  campaign: CampaignDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Pide la nueva fecha de cierre para extender una campaña o reabrir una cerrada. */
export function ExtendCampaignDialog({ campaign, open, onOpenChange }: ExtendCampaignDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="rounded-2xl text-[15px] sm:max-w-[480px]">
        {/* Se monta al abrir, así la fecha siempre empieza vacía. */}
        <ExtendForm campaign={campaign} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function ExtendForm({ campaign, onClose }: { campaign: CampaignDetail; onClose: () => void }) {
  const update = useUpdateCampaign(campaign.origin, campaign.id);
  const [day, setDay] = useState('');
  const [error, setError] = useState('');
  const closed = campaign.status === CampaignStatus.CLOSED;
  const now = new Date();
  const today = toBogotaDay(now);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (day <= today) {
      setError('Elige una fecha posterior a hoy.');
      return;
    }
    if (day <= toBogotaDay(campaign.startsAt)) {
      setError('La fecha de cierre debe ser posterior a la de inicio.');
      return;
    }
    try {
      // Una finalizada a mano conserva su cierre: si eligen esa misma fecha, pedir el
      // estado hace que la API avise en vez de dejarla cerrada sin decir nada.
      const reopen = closed ? { status: CampaignStatus.ACTIVE } : {};
      await update.mutateAsync([{ endsAt: endOfBogotaDay(day), ...reopen }]);
      toast.success(closed ? 'Campaña reabierta' : 'Fecha de cierre actualizada');
      onClose();
    } catch (cause) {
      // Aquí llega el 409 del tope de 20, con el mensaje listo de la API.
      toastApiError(cause);
    }
  }

  return (
    <>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <DialogTitle className="font-brand text-[22px] leading-tight font-semibold text-baq-blue-600">
            Reabrir o extender campaña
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
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <FormField
          label="Nueva fecha de cierre"
          required
          htmlFor="extend-ends-at"
          error={error}
          hint={`Debe ser posterior a hoy (${formatBogotaDate(now.toISOString())}, hora de Bogotá).`}
        >
          <Input
            id="extend-ends-at"
            type="date"
            value={day}
            aria-required="true"
            aria-invalid={!!error}
            onChange={(event) => {
              setDay(event.target.value);
              setError('');
            }}
          />
        </FormField>
        <DismissibleCallout id={closed ? 'reopen-campaign' : 'extend-campaign'} tone="info">
          {closed ? (
            <>
              La campaña vuelve a estar <strong>activa</strong>
              {campaign.origin === 'INSTITUTIONAL'
                ? ` y cuenta para el tope de ${MAX_OPEN_CAMPAIGNS_PER_SCHOOL}`
                : ''}
              .{' '}
            </>
          ) : null}
          Los criterios y la fecha de inicio no cambian.
        </DismissibleCallout>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" size="lg" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="accent" size="lg" disabled={update.isPending}>
            <RotateCcw aria-hidden="true" />
            {update.isPending ? 'Guardando…' : closed ? 'Reabrir campaña' : 'Extender campaña'}
          </Button>
        </div>
      </form>
    </>
  );
}
