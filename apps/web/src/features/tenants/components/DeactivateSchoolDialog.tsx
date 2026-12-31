import type { TenantDetail } from '@nexoedu/shared';
import { PowerOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { confirmsSchoolName } from '../tenants.rules';

/** Propiedades de {@link DeactivateSchoolDialog}. */
export interface DeactivateSchoolDialogProps {
  school: TenantDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  onConfirm: () => void;
}

/**
 * Confirmación para desactivar un colegio (vista ColDesactivar). Pide escribir el
 * nombre porque deja sin acceso a todo el colegio de una vez.
 */
export function DeactivateSchoolDialog({
  open,
  onOpenChange,
  ...props
}: DeactivateSchoolDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl text-[15px] sm:max-w-[520px]">
        {/* Se monta al abrir: lo escrito no queda guardado para la próxima vez. */}
        <ConfirmForm {...props} onCancel={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function ConfirmForm({
  school,
  pending,
  onConfirm,
  onCancel,
}: Pick<DeactivateSchoolDialogProps, 'school' | 'pending' | 'onConfirm'> & {
  onCancel: () => void;
}) {
  const [text, setText] = useState('');
  const confirmed = confirmsSchoolName(text, school.name);
  const admins = school.admins.length;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (confirmed && !pending) onConfirm();
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <DialogHeader>
        <DialogTitle className="pr-8 font-brand text-[22px] font-semibold text-baq-blue-600">
          ¿Desactivar esta institución?
        </DialogTitle>
        <DialogDescription className="text-[15px] wrap-anywhere text-text-secondary">
          {school.name}
        </DialogDescription>
      </DialogHeader>
      <ul className="list-disc pl-5 leading-relaxed text-text-secondary">
        <li>
          Se cierran ya las sesiones de {admins === 1 ? 'su' : 'sus'} {admins}{' '}
          {admins === 1 ? 'administrador' : 'administradores'} y{' '}
          {school.studentCount.toLocaleString('es-CO')}{' '}
          {school.studentCount === 1 ? 'estudiante' : 'estudiantes'}.
        </li>
        <li>Nadie de la institución puede iniciar sesión mientras esté inactiva.</li>
        <li>Los datos, campañas e historial se conservan.</li>
      </ul>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="confirm-school-name" className="text-[15px]">
          Para confirmar, escribe el nombre de la institución
        </Label>
        <p id="confirm-school-name-help" className="text-sm">
          <strong className="wrap-anywhere text-baq-blue-600 select-all">{school.name}</strong>
        </p>
        <Input
          id="confirm-school-name"
          autoComplete="off"
          aria-describedby="confirm-school-name-help"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
      <DialogFooter className="m-0 gap-2 border-0 bg-transparent p-0">
        <Button type="button" variant="outline" size="lg" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" variant="danger" size="lg" disabled={!confirmed || pending}>
          <PowerOff aria-hidden="true" />
          {pending ? 'Desactivando…' : 'Desactivar institución'}
        </Button>
      </DialogFooter>
    </form>
  );
}
