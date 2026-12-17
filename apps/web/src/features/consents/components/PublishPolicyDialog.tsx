import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

/** Propiedades de {@link PublishPolicyDialog}. */
export interface PublishPolicyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Nombre del colegio de la sesión. */
  tenantName: string;
  /** La publicación está en curso. */
  pending: boolean;
  onConfirm: () => void;
}

/**
 * Último aviso antes de publicar (vista PolConfirma): publicar obliga a todos
 * los estudiantes del colegio a aceptar la política otra vez.
 */
export function PublishPolicyDialog({
  open,
  onOpenChange,
  tenantName,
  pending,
  onConfirm,
}: PublishPolicyDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="gap-4 rounded-2xl p-6 text-[15px] sm:max-w-[480px]"
      >
        <DialogHeader>
          <DialogTitle className="font-brand text-[22px] font-semibold text-baq-blue-600">
            ¿Publicar la nueva versión?
          </DialogTitle>
          <DialogDescription className="text-[15px] text-text-secondary">
            Política de datos · {tenantName}
          </DialogDescription>
        </DialogHeader>
        <p className="leading-normal text-text-secondary">
          Todos los estudiantes del colegio tendrán que aceptarla otra vez. Quien tenga NexoEdu
          abierto la verá en su siguiente acción.
        </p>
        <DialogFooter className="m-0 gap-2 border-0 bg-transparent p-0">
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button variant="accent" size="lg" disabled={pending} onClick={onConfirm}>
            <Send aria-hidden="true" />
            {pending ? 'Publicando…' : 'Publicar versión'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
