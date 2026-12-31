import { zodResolver } from '@hookform/resolvers/zod';
import { ExitRequestKind, type StudentDetail, type WithdrawStudentRequest } from '@nexoedu/shared';
import { UserMinus } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toastApiError } from '@/lib/api/errors';
import { useWithdrawStudent } from '../api';
import { withdrawSchema } from '../exit-requests.schema';
import { ExitKindField } from './ExitKindField';
import { ExitTextField } from './ExitTextField';
import { WithdrawalEffects } from './WithdrawalEffects';

/** Propiedades de {@link WithdrawDialog}. */
export interface WithdrawDialogProps {
  student: StudentDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Retira al estudiante desde su ficha, por ejemplo si la familia fue al colegio. */
export function WithdrawDialog({ student, open, onOpenChange }: WithdrawDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl text-[15px] sm:max-w-[520px]">
        {/* Se monta al abrir: lo escrito no queda guardado para la próxima vez. */}
        <WithdrawForm student={student} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function WithdrawForm({ student, onClose }: { student: StudentDetail; onClose: () => void }) {
  const withdraw = useWithdrawStudent(student.id);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<WithdrawStudentRequest>({
    resolver: zodResolver(withdrawSchema),
    defaultValues: { kind: ExitRequestKind.TRANSFER, reason: '' },
  });
  const reason = useWatch({ control, name: 'reason' });
  const fullName = `${student.firstNames} ${student.lastNames}`;

  async function onSubmit(values: WithdrawStudentRequest) {
    try {
      await withdraw.mutateAsync(values);
      toast.success(`${fullName} quedó retirado de la institución`);
      onClose();
    } catch (error) {
      toastApiError(error);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
      <DialogHeader>
        <DialogTitle className="pr-8 font-brand text-[22px] font-semibold text-baq-blue-600">
          Retirar de la institución
        </DialogTitle>
        <DialogDescription className="text-[15px] wrap-anywhere text-text-secondary">
          {fullName} · {student.documentTypeCode} {student.documentNumber}
        </DialogDescription>
      </DialogHeader>
      <Controller
        control={control}
        name="kind"
        render={({ field }) => <ExitKindField value={field.value} onChange={field.onChange} />}
      />
      <ExitTextField
        id="withdraw-reason"
        label="Motivo"
        error={errors.reason?.message}
        count={reason.length}
        {...register('reason')}
      />
      <WithdrawalEffects />
      <DialogFooter className="m-0 gap-2 border-0 bg-transparent p-0">
        <Button type="button" variant="outline" size="lg" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" variant="danger" size="lg" disabled={withdraw.isPending}>
          <UserMinus aria-hidden="true" />
          {withdraw.isPending ? 'Retirando…' : 'Retirar estudiante'}
        </Button>
      </DialogFooter>
    </form>
  );
}
