import { zodResolver } from '@hookform/resolvers/zod';
import {
  ExitRequestedBy,
  ExitRequestStatus,
  type ExitRequestItem,
  type RejectExitRequest,
} from '@nexoedu/shared';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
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
import { formatBogotaDate } from '@/lib/dates';
import { useAcceptExitRequest, useRejectExitRequest } from '../api';
import { EXIT_KIND_VIEW } from '../exit-requests.rules';
import { rejectSchema } from '../exit-requests.schema';
import { ExitStatusBadge } from './ExitStatusBadge';
import { ExitTextField } from './ExitTextField';
import { WithdrawalEffects } from './WithdrawalEffects';

/** Propiedades de {@link ExitRequestDialog}. */
export interface ExitRequestDialogProps {
  request: ExitRequestItem;
  onClose: () => void;
}

/**
 * Detalle de una solicitud. Si está pendiente, desde aquí se acepta o se rechaza;
 * los dos caminos piden un paso más para que nadie lo haga sin querer.
 */
export function ExitRequestDialog({ request, onClose }: ExitRequestDialogProps) {
  const [step, setStep] = useState<'detail' | 'accept' | 'reject'>('detail');
  const { student } = request;
  const back = () => setStep('detail');

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="rounded-2xl text-[15px] sm:max-w-[520px]">
        <div className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="pr-8 font-brand text-[22px] font-semibold text-baq-blue-600">
              {step === 'accept'
                ? '¿Aceptar y retirar al estudiante?'
                : step === 'reject'
                  ? 'Rechazar la solicitud'
                  : `Solicitud de ${EXIT_KIND_VIEW[request.kind].label.toLowerCase()}`}
            </DialogTitle>
            <DialogDescription className="text-[15px] wrap-anywhere text-text-secondary">
              {student.firstNames} {student.lastNames} · {student.documentTypeCode}{' '}
              {student.documentNumber}
            </DialogDescription>
          </DialogHeader>
          {step === 'accept' ? (
            <AcceptStep request={request} onBack={back} onDone={onClose} />
          ) : step === 'reject' ? (
            <RejectStep request={request} onBack={back} onDone={onClose} />
          ) : (
            <>
              <RequestDetail request={request} />
              {request.status === ExitRequestStatus.PENDING ? (
                <DialogFooter className="m-0 gap-2 border-0 bg-transparent p-0">
                  <Button variant="outline" size="lg" onClick={() => setStep('reject')}>
                    Rechazar
                  </Button>
                  <Button variant="accent" size="lg" onClick={() => setStep('accept')}>
                    Aceptar solicitud
                  </Button>
                </DialogFooter>
              ) : null}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RequestDetail({ request }: { request: ExitRequestItem }) {
  const { guardian } = request;
  const items = [
    {
      label:
        request.requestedBy === ExitRequestedBy.ADMIN ? 'Retirado por la institución' : 'Enviada',
      value: formatBogotaDate(request.createdAt),
    },
    { label: 'Motivo', value: request.reason },
    ...(guardian
      ? [
          {
            label: 'Acudiente que la confirmó',
            value: `${guardian.fullName} (${guardian.relationship}) · ${guardian.documentTypeCode} ${guardian.documentNumber}`,
          },
        ]
      : []),
    ...(request.decisionNote ? [{ label: 'Tu respuesta', value: request.decisionNote }] : []),
  ];
  return (
    <>
      <div>
        <ExitStatusBadge status={request.status} />
      </div>
      <dl className="flex flex-col gap-3.5">
        {items.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-sm text-text-muted">{label}</dt>
            <dd className="mt-0.5 whitespace-pre-line wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

interface StepProps {
  request: ExitRequestItem;
  onBack: () => void;
  onDone: () => void;
}

function AcceptStep({ request, onBack, onDone }: StepProps) {
  const accept = useAcceptExitRequest();

  function confirm() {
    accept.mutate(request.id, {
      onSuccess: () => {
        toast.success('Solicitud aceptada. El estudiante quedó retirado.');
        onDone();
      },
      onError: toastApiError,
    });
  }

  return (
    <>
      <WithdrawalEffects />
      <DialogFooter className="m-0 gap-2 border-0 bg-transparent p-0">
        <Button variant="outline" size="lg" onClick={onBack}>
          Volver
        </Button>
        <Button variant="danger" size="lg" disabled={accept.isPending} onClick={confirm}>
          {accept.isPending ? 'Retirando…' : 'Aceptar y retirar'}
        </Button>
      </DialogFooter>
    </>
  );
}

function RejectStep({ request, onBack, onDone }: StepProps) {
  const reject = useRejectExitRequest();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<RejectExitRequest>({
    resolver: zodResolver(rejectSchema),
    defaultValues: { note: '' },
  });
  const note = useWatch({ control, name: 'note' });

  async function onSubmit(values: RejectExitRequest) {
    try {
      await reject.mutateAsync({ id: request.id, ...values });
      toast.success('Solicitud rechazada. Le avisamos al estudiante.');
      onDone();
    } catch (error) {
      toastApiError(error);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
      <ExitTextField
        id="reject-note"
        label="Respuesta para el estudiante"
        hint="La lee tal cual. Por ejemplo: falta el paz y salvo."
        error={errors.note?.message}
        count={note.length}
        {...register('note')}
      />
      <DialogFooter className="m-0 gap-2 border-0 bg-transparent p-0">
        <Button type="button" variant="outline" size="lg" onClick={onBack}>
          Volver
        </Button>
        <Button type="submit" variant="danger" size="lg" disabled={reject.isPending}>
          {reject.isPending ? 'Enviando…' : 'Rechazar solicitud'}
        </Button>
      </DialogFooter>
    </form>
  );
}
