import type { ImportBatchSummary } from '@nexoedu/shared';
import { Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { toastApiError } from '@/lib/api/errors';
import { useRetryInvitations } from '../api';
import { pluralize } from '../imports.rules';

/**
 * Botón "Reenviar invitaciones fallidas" de un lote importado (HU-39F). Sin
 * fallidas no se muestra.
 */
export function RetryInvitationsButton({ batch }: { batch: ImportBatchSummary }) {
  const retry = useRetryInvitations(batch.id);
  if (!batch.invitationsFailed) return null;

  function handleClick() {
    retry.mutate(undefined, {
      onSuccess: ({ requeued }) => {
        // 0 no es un error: otra persona u otro clic ya las había reenviado.
        if (requeued === 0) {
          toast.info('No quedaban invitaciones por reenviar');
          return;
        }
        toast.success(`Reenviamos ${pluralize(requeued, 'invitación', 'invitaciones')}`, {
          description: 'Pueden tardar unos minutos en salir.',
        });
      },
      onError: (error) => toastApiError(error),
    });
  }

  return (
    <Button variant="outline" size="lg" disabled={retry.isPending} onClick={handleClick}>
      <Send aria-hidden="true" />
      {retry.isPending ? 'Reenviando…' : 'Reenviar invitaciones fallidas'}
    </Button>
  );
}
