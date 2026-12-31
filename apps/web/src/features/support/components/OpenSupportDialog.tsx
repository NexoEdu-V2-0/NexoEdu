import {
  CONTEXTUAL_ACCESS_DURATION_MINUTES,
  CONTEXTUAL_ACCESS_REASON_MAX_LENGTH,
  type OpenContextualAccessRequest,
  type TenantDetail,
} from '@nexoedu/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { CharacterCount, Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';
import { setSupportAccess } from '@/lib/support/support-store';
import { useOpenSupportAccess } from '../api';
import { supportReasonSchema } from '../support.rules';

/** Propiedades de {@link OpenSupportDialog}. */
export interface OpenSupportDialogProps {
  school: TenantDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** "Ver como colegio": pide el motivo y entra en modo soporte. */
export function OpenSupportDialog({ school, open, onOpenChange }: OpenSupportDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl text-[15px] sm:max-w-[540px]">
        {/* Se monta al abrir: el motivo no queda escrito para la próxima vez. */}
        <ReasonForm school={school} onCancel={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function ReasonForm({ school, onCancel }: { school: TenantDetail; onCancel: () => void }) {
  const navigate = useNavigate();
  const openAccess = useOpenSupportAccess(school.id);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<OpenContextualAccessRequest>({
    resolver: zodResolver(supportReasonSchema),
    defaultValues: { reason: '' },
  });
  const reason = useWatch({ control, name: 'reason' }) ?? '';

  async function onSubmit(values: OpenContextualAccessRequest) {
    try {
      const session = await openAccess.mutateAsync(values);
      setSupportAccess({ ...session, tenantName: school.name });
      await navigate('/admin/students');
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) {
        setError('reason', { message: error.message });
      } else {
        toastApiError(error);
      }
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
      <DialogHeader>
        <DialogTitle className="pr-8 font-brand text-[22px] font-semibold text-baq-blue-600">
          Ver como institución
        </DialogTitle>
        <DialogDescription className="text-[15px] wrap-anywhere text-text-secondary">
          {school.name}
        </DialogDescription>
      </DialogHeader>
      <ul className="list-disc pl-5 leading-relaxed text-text-secondary">
        <li>
          Verás las pantallas del administrador de esta institución durante{' '}
          {CONTEXTUAL_ACCESS_DURATION_MINUTES} minutos.
        </li>
        <li>
          Solo puedes consultar: no se puede crear, editar ni descargar archivos con datos
          personales.
        </li>
        <li>Tu entrada, el motivo y cada consulta quedan en la auditoría.</li>
      </ul>
      <FormField
        label="Motivo del acceso"
        htmlFor="support-reason"
        required
        error={errors.reason?.message}
      >
        <Textarea
          id="support-reason"
          rows={4}
          aria-invalid={!!errors.reason}
          aria-describedby="support-reason-help"
          {...register('reason')}
        />
        <div
          id="support-reason-help"
          className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-[13px] text-text-muted"
        >
          <span>Queda guardado con tu acceso. No escribas datos personales.</span>
          <CharacterCount count={reason.trim().length} max={CONTEXTUAL_ACCESS_REASON_MAX_LENGTH} />
        </div>
      </FormField>
      <DialogFooter className="m-0 gap-2 border-0 bg-transparent p-0">
        <Button type="button" variant="outline" size="lg" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" size="lg" disabled={isSubmitting}>
          <Eye aria-hidden="true" />
          {isSubmitting ? 'Entrando…' : 'Entrar en modo soporte'}
        </Button>
      </DialogFooter>
    </form>
  );
}
