import {
  CAMPAIGN_DOCUMENT_TEXT_MAX_LENGTH,
  CampaignDocumentStatus,
  type CampaignDocumentSubmission,
  type ReviewCampaignDocumentRequest,
} from '@nexoedu/shared';
import { Check, Download, Undo2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { formatDate } from '@/features/students/students.rules';
import { toastApiError } from '@/lib/api/errors';
import { downloadSubmission, useReviewSubmission, useSubmissionPhoto } from '../api';
import { documentStatusView } from '../document.rules';

/** Propiedades de {@link SubmissionDialog}. */
export interface SubmissionDialogProps {
  campaignId: string;
  documentName: string;
  student: CampaignDocumentSubmission;
  onClose: () => void;
}

/** Lo que devolvió un estudiante: verlo, aprobarlo o devolverlo con un motivo. */
export function SubmissionDialog({
  campaignId,
  documentName,
  student,
  onClose,
}: SubmissionDialogProps) {
  const review = useReviewSubmission(campaignId, student.studentId);
  const [returning, setReturning] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const view = documentStatusView(student.status);
  const inReview = student.status === CampaignDocumentStatus.IN_REVIEW;
  const approved = student.status === CampaignDocumentStatus.APPROVED;

  async function send(input: ReviewCampaignDocumentRequest) {
    try {
      await review.mutateAsync(input);
      toast.success(
        input.status === 'APPROVED'
          ? 'Documento aprobado. Le avisamos al estudiante.'
          : 'Documento devuelto. Le avisamos al estudiante.',
      );
    } catch (failure) {
      toastApiError(failure);
    }
    // También si falla: la lista se vuelve a pedir y muestra el estado de verdad.
    onClose();
  }

  function sendBack() {
    if (!reason.trim()) {
      setError('Escribe por qué lo devuelves.');
      return;
    }
    void send({ status: 'RETURNED', reason: reason.trim() });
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
        className="max-h-[92dvh] overflow-y-auto rounded-2xl text-[15px] sm:max-w-[560px]"
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <DialogTitle className="font-brand text-[22px] leading-tight font-semibold wrap-anywhere text-baq-blue-600">
              {student.firstNames} {student.lastNames}
            </DialogTitle>
            <DialogDescription className="mt-1.5 text-[15px] wrap-anywhere text-text-secondary">
              {documentName}
              {student.submittedAt ? ` · subido el ${formatDate(student.submittedAt)}` : ''}
            </DialogDescription>
            <Badge variant={view.badge} className="mt-2">
              {view.label}
            </Badge>
          </div>
          <DialogClose
            aria-label="Cerrar"
            render={<Button variant="ghost" size="icon-lg" className="-mt-1 -mr-2" />}
          >
            <X aria-hidden="true" />
          </DialogClose>
        </div>

        {student.returnReason ? (
          <Callout tone="warning" title="Lo devolviste por:">
            <span className="wrap-anywhere">{student.returnReason}</span>
          </Callout>
        ) : null}

        {student.fileKind === null ? (
          <Callout tone="info">
            El archivo ya se borró porque pasaron 90 días desde que terminó la campaña.
          </Callout>
        ) : (
          <>
            {student.fileKind === 'IMAGE' ? (
              <Photo campaignId={campaignId} studentId={student.studentId} />
            ) : (
              <p className="text-text-secondary">Es un PDF: descárgalo para verlo.</p>
            )}
            <Button
              variant="outline"
              size="lg"
              onClick={() => downloadSubmission(campaignId, student.studentId).catch(toastApiError)}
            >
              <Download aria-hidden="true" />
              Descargar
            </Button>
          </>
        )}

        {returning ? (
          <>
            <FormField label="Motivo" required htmlFor="return-reason" error={error}>
              <Textarea
                id="return-reason"
                rows={3}
                maxLength={CAMPAIGN_DOCUMENT_TEXT_MAX_LENGTH}
                placeholder="No se ve la firma. Toma la foto con más luz."
                aria-required="true"
                aria-invalid={!!error}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </FormField>
            <div className="flex flex-wrap justify-end gap-2 *:w-full sm:*:w-auto">
              <Button variant="outline" size="lg" onClick={() => setReturning(false)}>
                Cancelar
              </Button>
              <Button variant="accent" size="lg" disabled={review.isPending} onClick={sendBack}>
                <Undo2 aria-hidden="true" />
                Devolver y avisar
              </Button>
            </div>
          </>
        ) : inReview || approved ? (
          <div className="flex flex-wrap justify-end gap-2 *:w-full sm:*:w-auto">
            <Button variant="outline" size="lg" onClick={() => setReturning(true)}>
              <Undo2 aria-hidden="true" />
              Devolver con un motivo
            </Button>
            {inReview ? (
              <Button
                variant="accent"
                size="lg"
                disabled={review.isPending}
                onClick={() => send({ status: 'APPROVED' })}
              >
                <Check aria-hidden="true" />
                Aprobar
              </Button>
            ) : null}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function Photo({ campaignId, studentId }: { campaignId: string; studentId: string }) {
  const { data: blob, isError } = useSubmissionPhoto(campaignId, studentId);
  const image = useRef<HTMLImageElement>(null);

  // El navegador necesita una URL para pintar los bytes; se suelta al cerrar.
  useEffect(() => {
    if (!blob || !image.current) return;
    const url = URL.createObjectURL(blob);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  if (isError) {
    return <Callout tone="danger">No pudimos mostrar la foto. Intenta descargarla.</Callout>;
  }
  if (!blob) return <Skeleton className="h-64 w-full" />;
  return (
    <img
      ref={image}
      alt="Documento que subió el estudiante"
      className="max-h-[55dvh] w-full rounded-xl bg-bg-media object-contain"
    />
  );
}
