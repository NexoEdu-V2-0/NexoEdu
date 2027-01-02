import {
  CAMPAIGN_DOCUMENT_MAX_MB,
  CampaignDocumentStatus,
  type MyCampaignDocument,
  type MyEnrollment,
} from '@nexoedu/shared';
import { Download, Send } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { SectionCard } from '@/components/ui/section-card';
import { FilePicker } from '@/features/campaigns/components/FilePicker';
import {
  documentFileError,
  documentStatusView,
  SUBMISSION_ACCEPT,
} from '@/features/campaigns/document.rules';
import { formatDate } from '@/features/students/students.rules';
import { toastApiError } from '@/lib/api/errors';
import { downloadMyDocument, useSubmitDocument } from '../api';

/** Propiedades de {@link DocumentCard}. */
export interface DocumentCardProps {
  enrollment: MyEnrollment;
  document: MyCampaignDocument;
}

/** El documento de la institución: descargarlo, devolverlo y saber en qué va. */
export function DocumentCard({ enrollment, document }: DocumentCardProps) {
  const view = documentStatusView(document.status);
  return (
    <SectionCard
      title={document.name}
      action={document.mustReturn ? <Badge variant={view.badge}>{view.label}</Badge> : null}
    >
      {document.instructions ? (
        <p className="wrap-anywhere whitespace-pre-line">{document.instructions}</p>
      ) : null}
      {document.mustReturn ? <StatusText document={document} /> : null}
      <div className="flex flex-wrap gap-2 *:w-full sm:*:w-auto">
        <Button
          variant="outline"
          size="lg"
          onClick={() => downloadMyDocument(enrollment, 'template').catch(toastApiError)}
        >
          <Download aria-hidden="true" />
          Descargar documento (PDF)
        </Button>
        {document.hasFile ? (
          <Button
            variant="ghost"
            size="lg"
            onClick={() => downloadMyDocument(enrollment, 'mine').catch(toastApiError)}
          >
            <Download aria-hidden="true" />
            Descargar lo que subí
          </Button>
        ) : null}
      </div>
      {document.canSubmit ? <SubmitDocument enrollment={enrollment} /> : null}
      {document.mustReturn ? (
        <p className="text-[13px] text-text-muted">Tu documento solo lo ven tú y tu institución.</p>
      ) : null}
    </SectionCard>
  );
}

/** Qué pasó con el documento y qué sigue. */
function StatusText({ document }: { document: MyCampaignDocument }) {
  switch (document.status) {
    case CampaignDocumentStatus.RETURNED:
      return (
        <Callout tone="danger" title="Tu institución escribió:">
          <span className="wrap-anywhere whitespace-pre-line">{document.returnReason}</span>
        </Callout>
      );
    case CampaignDocumentStatus.IN_REVIEW:
      return (
        <p className="text-text-secondary">
          Lo subiste el {formatDate(document.submittedAt!)}. Te avisamos cuando tu institución lo
          revise.
        </p>
      );
    case CampaignDocumentStatus.APPROVED:
      return <p className="text-text-secondary">Tu institución lo revisó y está en orden.</p>;
    default:
      if (!document.canSubmit) {
        return (
          <p className="text-text-secondary">
            Ya pasó la fecha para subirlo. Si lo necesitas, habla con tu institución.
          </p>
        );
      }
      return (
        <p className="text-text-secondary">
          Descárgalo, complétalo y súbelo aquí
          {document.dueDate
            ? ` hasta el ${formatDate(document.dueDate)}`
            : ' antes del cierre de la campaña'}
          .
        </p>
      );
  }
}

/** Elegir el archivo y enviarlo. Son dos pasos porque después no se puede cambiar. */
function SubmitDocument({ enrollment }: { enrollment: MyEnrollment }) {
  const submit = useSubmitDocument(enrollment);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string>();

  function choose(chosen: File) {
    const problem = documentFileError(chosen, SUBMISSION_ACCEPT);
    setError(problem ?? undefined);
    setFile(problem ? null : chosen);
  }

  async function send() {
    if (!file) return;
    try {
      await submit.mutateAsync(file);
      toast.success('Documento enviado. Queda en revisión.');
    } catch (failure) {
      toastApiError(failure);
    }
  }

  return (
    <>
      <FilePicker
        label="Tu documento"
        accept={SUBMISSION_ACCEPT}
        file={file}
        emptyText={`Una foto o un PDF de hasta ${CAMPAIGN_DOCUMENT_MAX_MB} MB`}
        chooseLabel="Subir mi documento"
        error={error}
        onChoose={choose}
      />
      {file ? (
        <>
          <Button
            variant="accent"
            size="lg"
            className="sm:w-fit"
            disabled={submit.isPending}
            onClick={send}
          >
            <Send aria-hidden="true" />
            {submit.isPending ? 'Enviando…' : 'Enviar a mi institución'}
          </Button>
          <p className="text-[13px] text-text-muted">
            Revisa que se lea bien: mientras lo revisan no podrás cambiarlo.
          </p>
        </>
      ) : null}
    </>
  );
}
