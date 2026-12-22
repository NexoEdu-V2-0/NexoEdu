import type { StudentListItem } from '@nexoedu/shared';
import { GraduationCap, X } from 'lucide-react';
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
import { useGraduateStudents } from '../api';
import { studentCount, toGraduationResult, type GraduationResult } from '../graduation.rules';

/** Propiedades del diálogo de graduación. */
export interface GraduateDialogProps {
  students: StudentListItem[];
  onClose: () => void;
  /** Se llama con quiénes pasaron y quiénes no. */
  onDone: (result: GraduationResult) => void;
}

/** Último aviso antes de graduar, porque no se puede deshacer desde la plataforma. */
export function GraduateDialog({ students, onClose, onDone }: GraduateDialogProps) {
  const graduate = useGraduateStudents();
  const label = studentCount(students.length);

  async function confirm() {
    try {
      const response = await graduate.mutateAsync(students.map((student) => student.id));
      onDone(toGraduationResult(students, response));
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
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto rounded-2xl p-6 text-[15px] sm:max-w-[520px]"
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <DialogTitle className="font-brand text-[22px] leading-tight font-semibold text-baq-blue-600">
              ¿Graduar a {label}?
            </DialogTitle>
            <DialogDescription className="mt-1.5 text-[15px] text-text-secondary">
              {students.length === 1 ? 'Pasará' : 'Pasarán'} de «Activo» a «Egresado».
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Cerrar"
            render={<Button variant="ghost" size="icon-lg" className="-mt-1 -mr-2" />}
          >
            <X aria-hidden="true" />
          </DialogClose>
        </div>
        <ul className="max-h-52 list-disc overflow-y-auto rounded-xl border border-border-subtle bg-bg-subtle py-2.5 pr-4 pl-8 font-semibold">
          {students.map((student) => (
            <li key={student.id} className="wrap-anywhere">
              {student.lastNames}, {student.firstNames}
            </li>
          ))}
        </ul>
        <Callout tone="warning">
          Graduar <strong>no se puede deshacer</strong> desde la plataforma. Conservan su cuenta y
          su historial, y quedan como egresados para el seguimiento posterior. Se registra en la
          auditoría.
        </Callout>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="lg" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="accent" size="lg" disabled={graduate.isPending} onClick={confirm}>
            <GraduationCap aria-hidden="true" />
            {graduate.isPending ? 'Graduando…' : `Graduar a ${label}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
