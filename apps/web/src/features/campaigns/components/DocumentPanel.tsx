import {
  CampaignStatus,
  type CampaignDetail,
  type CampaignDocument,
  type CampaignDocumentFilter,
  type CampaignDocumentReview,
  type CampaignDocumentSubmission,
  type CatalogItem,
} from '@nexoedu/shared';
import { ChevronRight, Download, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTablePagination } from '@/components/ui/data-table';
import { DEFAULT_PAGE_SIZE } from '@/components/ui/data-table.rules';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton } from '@/components/ui/skeleton';
import { catalogName, formatDate } from '@/features/students/students.rules';
import { DownloadLockedNote } from '@/features/support/components/DownloadLockedNote';
import { totalPages } from '@/features/tenants/tenants.rules';
import { toastApiError } from '@/lib/api/errors';
import { cn } from '@/lib/utils';
import { useReadOnly } from '@/lib/support/use-support-mode';
import { downloadCampaignDocument, useDocumentReview } from '../api';
import { documentStatusView } from '../document.rules';
import { SubmissionDialog } from './SubmissionDialog';

/** Propiedades de {@link DocumentPanel}. */
export interface DocumentPanelProps {
  campaign: CampaignDetail;
  document: CampaignDocument;
  grades: CatalogItem[] | undefined;
}

/** El documento de la campaña y lo que han devuelto los estudiantes, para la institución. */
export function DocumentPanel({ campaign, document, grades }: DocumentPanelProps) {
  const readOnly = useReadOnly();
  const published = campaign.status !== CampaignStatus.DRAFT;
  return (
    <SectionCard
      title={document.name}
      description={
        !document.mustReturn
          ? 'Los inscritos solo lo descargan.'
          : document.dueDate
            ? `Los inscritos lo devuelven hasta el ${formatDate(document.dueDate)}.`
            : 'Los inscritos lo devuelven hasta el cierre de la campaña.'
      }
      action={
        readOnly ? null : (
          <Button
            variant="outline"
            size="lg"
            className="w-full sm:w-auto"
            onClick={() => downloadCampaignDocument(campaign.id).catch(toastApiError)}
          >
            <Download aria-hidden="true" />
            Descargar documento
          </Button>
        )
      }
    >
      {document.instructions ? (
        <p className="wrap-anywhere whitespace-pre-line text-text-secondary">
          {document.instructions}
        </p>
      ) : null}
      {readOnly ? (
        // Ni se pide: la API responde 403 y eso cerraría el modo soporte.
        <DownloadLockedNote>
          Los documentos de los estudiantes solo los ve la institución.
        </DownloadLockedNote>
      ) : document.mustReturn && published ? (
        <Submissions campaignId={campaign.id} documentName={document.name} grades={grades} />
      ) : null}
    </SectionCard>
  );
}

const COUNTS: {
  status: CampaignDocumentFilter;
  key: Exclude<keyof CampaignDocumentReview, 'students'>;
  label: string;
}[] = [
  { status: 'IN_REVIEW', key: 'inReview', label: 'Por revisar' },
  { status: 'PENDING', key: 'pending', label: 'Sin enviar' },
  { status: 'RETURNED', key: 'returned', label: 'Devueltos' },
  { status: 'APPROVED', key: 'approved', label: 'Aprobados' },
];

function Submissions({
  campaignId,
  documentName,
  grades,
}: {
  campaignId: string;
  documentName: string;
  grades: CatalogItem[] | undefined;
}) {
  const [filter, setFilter] = useState<CampaignDocumentFilter | ''>('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [open, setOpen] = useState<CampaignDocumentSubmission | null>(null);
  const { data, error, isError, refetch } = useDocumentReview(campaignId, filter, page, pageSize);

  useEffect(() => {
    if (error) toastApiError(error);
  }, [error]);

  if (isError && !data) {
    return (
      <EmptyState
        title="No pudimos cargar los documentos"
        description="Revisa tu conexión e intenta de nuevo."
        action={
          <Button variant="outline" size="lg" onClick={() => refetch()}>
            Reintentar
          </Button>
        }
      />
    );
  }
  if (!data) {
    return (
      <div aria-label="Cargando documentos">
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  const { students } = data;
  return (
    <>
      <div
        role="group"
        aria-label="Filtrar por estado"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {COUNTS.map(({ status, key, label }) => (
          <Button
            key={status}
            variant="outline"
            aria-pressed={filter === status}
            className="h-auto flex-col items-start gap-0 rounded-xl px-3.5 py-2.5 aria-pressed:border-baq-blue-600 aria-pressed:bg-baq-blue-50"
            // Tocar la misma cifra otra vez vuelve a mostrarlos todos.
            onClick={() => {
              setFilter(filter === status ? '' : status);
              setPage(1);
            }}
          >
            <span className="font-brand text-2xl font-semibold text-baq-blue-600">{data[key]}</span>
            <span className="text-sm font-normal text-text-secondary">{label}</span>
          </Button>
        ))}
      </div>
      {students.items.length === 0 ? (
        <EmptyState
          icon={<FileText aria-hidden="true" />}
          title={filter ? 'Nadie está en ese estado' : 'Todavía no hay inscritos'}
          description={
            filter
              ? 'Toca otra cifra para ver más estudiantes.'
              : 'Cuando alguien se inscriba, aquí verás si ya devolvió el documento.'
          }
        />
      ) : (
        <ul aria-label="Documentos de los estudiantes" className="flex flex-col gap-2">
          {students.items.map((student) => (
            <li key={student.studentId}>
              <SubmissionRow
                student={student}
                grade={catalogName(grades, student.gradeCode)}
                onOpen={() => setOpen(student)}
              />
            </li>
          ))}
        </ul>
      )}
      {students.total > 0 ? (
        <DataTablePagination
          page={students.page}
          totalPages={totalPages(students.total, students.pageSize)}
          pageSize={students.pageSize}
          total={students.total}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      ) : null}
      {open ? (
        <SubmissionDialog
          campaignId={campaignId}
          documentName={documentName}
          student={open}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}

function SubmissionRow({
  student,
  grade,
  onOpen,
}: {
  student: CampaignDocumentSubmission;
  grade: string;
  onOpen: () => void;
}) {
  const view = documentStatusView(student.status);
  const sent = student.submittedAt !== null;
  return (
    <Button
      variant="outline"
      disabled={!sent}
      onClick={onOpen}
      className={cn(
        'h-auto w-full justify-between gap-3 rounded-xl px-3.5 py-3 text-left whitespace-normal',
        // Sin enviar no hay nada que abrir, pero el nombre se tiene que leer bien.
        !sent && 'disabled:opacity-100',
      )}
    >
      <span className="min-w-0">
        <span className="block font-semibold wrap-anywhere">
          {student.lastNames}, {student.firstNames}
        </span>
        <span className="block text-sm font-normal text-text-muted">
          {[grade, student.groupName, sent ? formatDate(student.submittedAt!) : null]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <Badge variant={view.badge}>{view.label}</Badge>
        <ChevronRight className={cn('size-4', !sent && 'invisible')} aria-hidden="true" />
      </span>
    </Button>
  );
}
