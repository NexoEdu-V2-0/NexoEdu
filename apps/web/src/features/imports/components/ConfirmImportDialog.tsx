import type { ImportInvitationsForecast } from '@nexoedu/shared';
import { CircleCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { pluralize } from '../imports.rules';
import { ImportNotice } from './ImportNotice';

/** Propiedades del diálogo de confirmación. */
export interface ConfirmImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fileName: string;
  /** Estudiantes que se van a guardar (nuevos + actualizados). */
  studentCount: number;
  /** Pronóstico de invitaciones; si no llega (pendiente back), no se muestra ese párrafo. */
  forecast?: ImportInvitationsForecast | null;
  /** La confirmación está en curso. */
  pending: boolean;
  onConfirm: () => void;
}

/**
 * Último aviso antes de guardar. La advertencia de que la carga sobrescribe datos
 * es fija (ADR 0014): un documento que ya existe en el colegio se actualiza con lo
 * del archivo, aunque el estudiante lo haya cambiado en una campaña.
 */
export function ConfirmImportDialog({
  open,
  onOpenChange,
  fileName,
  studentCount,
  forecast,
  pending,
  onConfirm,
}: ConfirmImportDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="gap-4 rounded-2xl p-6 text-[15px] sm:max-w-[480px]"
      >
        <DialogHeader>
          <DialogTitle className="font-brand text-[22px] font-semibold text-baq-blue-600">
            ¿Confirmar la importación?
          </DialogTitle>
          <DialogDescription className="text-[15px] text-text-secondary">
            {pluralize(studentCount, 'estudiante', 'estudiantes')} de{' '}
            <strong className="wrap-anywhere text-baq-blue-600">{fileName}</strong>.
          </DialogDescription>
        </DialogHeader>
        <ImportNotice tone="warning">
          <p>
            <strong>Esta carga sobrescribe datos.</strong> Los estudiantes que ya existen se
            actualizan con lo que dice el archivo, incluso lo que ellos mismos cambiaron en las
            campañas. Cada cambio queda en el historial con el valor anterior.
          </p>
        </ImportNotice>
        {forecast ? (
          <p className="text-[15px] leading-normal text-text-secondary">
            Se enviarán{' '}
            <strong className="text-baq-blue-600">
              {pluralize(forecast.today, 'invitación', 'invitaciones')}
            </strong>{' '}
            hoy.
            {forecast.later > 0 ? (
              <>
                {' '}
                Las otras <strong className="text-baq-blue-600">{forecast.later}</strong> salen otro
                día por el límite diario de correos.
              </>
            ) : null}
          </p>
        ) : null}
        <DialogFooter className="m-0 gap-2 border-0 bg-transparent p-0">
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button variant="accent" size="lg" disabled={pending} onClick={onConfirm}>
            <CircleCheck aria-hidden="true" />
            Confirmar importación
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
