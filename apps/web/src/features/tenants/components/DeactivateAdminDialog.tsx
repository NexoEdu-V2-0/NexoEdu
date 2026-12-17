import { UserX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

/** Propiedades de {@link DeactivateAdminDialog}. */
export interface DeactivateAdminDialogProps {
  /** Correo del admin que se va a desactivar; `null` cierra el diálogo. */
  email: string | null;
  onCancel: () => void;
  pending: boolean;
  onConfirm: () => void;
}

/**
 * Confirmación antes de quitarle el acceso a un administrador (vista
 * ColAdminDesactivar). Desactivar cierra sus sesiones al instante.
 */
export function DeactivateAdminDialog({
  email,
  onCancel,
  pending,
  onConfirm,
}: DeactivateAdminDialogProps) {
  return (
    <Dialog open={email !== null} onOpenChange={(open) => (open ? undefined : onCancel())}>
      <DialogContent className="gap-4 rounded-2xl p-6 text-[15px] sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="font-brand text-[22px] font-semibold text-baq-blue-600">
            ¿Desactivar este administrador?
          </DialogTitle>
          <DialogDescription className="text-[15px] wrap-anywhere text-text-secondary">
            {email}
          </DialogDescription>
        </DialogHeader>
        <p className="leading-normal text-text-secondary">
          Sus sesiones se cierran al instante y ya no podrá entrar ni usar su enlace de invitación.
          Su historial se conserva y puedes activarlo de nuevo cuando quieras.
        </p>
        <DialogFooter className="m-0 gap-2 border-0 bg-transparent p-0">
          <Button variant="outline" size="lg" onClick={onCancel}>
            Cancelar
          </Button>
          <Button variant="danger" size="lg" disabled={pending} onClick={onConfirm}>
            <UserX aria-hidden="true" />
            {pending ? 'Desactivando…' : 'Desactivar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
