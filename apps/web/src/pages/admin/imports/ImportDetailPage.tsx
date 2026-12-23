import { ImportStatus, type ImportBatchDetail } from '@nexoedu/shared';
import { CircleCheck, Download, LoaderCircle, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import {
  downloadImportErrors,
  useConfirmImport,
  useImport,
  useRetryImport,
} from '@/features/imports/api';
import { ConfirmImportDialog } from '@/features/imports/components/ConfirmImportDialog';
import { ImportCounts } from '@/features/imports/components/ImportCounts';
import { ImportErrorsTable } from '@/features/imports/components/ImportErrorsTable';
import { ImportNotice } from '@/features/imports/components/ImportNotice';
import { ImportProgressBar } from '@/features/imports/components/ImportProgressBar';
import { ImportResultCard } from '@/features/imports/components/ImportResultCard';
import { ImportReviewing } from '@/features/imports/components/ImportReviewing';
import { ImportStatusBadge } from '@/features/imports/components/ImportStatusBadge';
import { ImportStepCard } from '@/features/imports/components/ImportStepCard';
import { ImportStepper } from '@/features/imports/components/ImportStepper';
import { ImportTimeline } from '@/features/imports/components/ImportTimeline';
import { RetryInvitationsButton } from '@/features/imports/components/RetryInvitationsButton';
import {
  canRetryImport,
  countRowsWithErrors,
  formatBogotaDateTime,
  importedBreakdown,
  importTimeline,
  invitationsStatusText,
  pluralize,
} from '@/features/imports/imports.rules';
import { useBreadcrumbEntity } from '@/layouts/AppLayout';
import { ApiError } from '@/lib/api/client';
import { DownloadLockedNote } from '@/features/support/components/DownloadLockedNote';
import { HideInSupport } from '@/features/support/components/HideInSupport';
import { toastApiError } from '@/lib/api/errors';
import { useReadOnly } from '@/lib/support/use-support-mode';
import type { ImportWizardState } from './ImportNewPage';

const NEW_IMPORT = '/admin/imports/new';

/**
 * Detalle de un lote (`/admin/imports/:id`). Tiene dos caras:
 *
 * - **Con pasos** (al llegar desde "Nueva carga", o con el lote en revisión,
 *   válido o guardándose): revisión, confirmación y resultado, como un asistente.
 * - **Desde el historial**: el resultado de una carga ya terminada, sin pasos.
 */
export function ImportDetailPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const fromWizard = (location.state as ImportWizardState | null)?.fromWizard === true;
  const batch = useImport(id);
  const confirm = useConfirmImport();
  const retry = useRetryImport();
  const [confirmStep, setConfirmStep] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  // Recién confirmada, la carga sigue como asistente hasta el paso "Listo".
  const [justConfirmed, setJustConfirmed] = useState(false);

  useBreadcrumbEntity(batch.data?.fileName);

  useEffect(() => {
    if (batch.error && !isNotFound(batch.error)) toastApiError(batch.error);
  }, [batch.error]);

  if (batch.isPending) {
    return (
      <div className="flex flex-col gap-5" aria-label="Cargando la carga">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-64 w-full max-w-[880px]" />
      </div>
    );
  }

  if (batch.isError) {
    return (
      <EmptyState
        title={isNotFound(batch.error) ? 'No encontramos esta carga' : 'No pudimos cargar la carga'}
        description={
          isNotFound(batch.error)
            ? 'Puede que el enlace esté mal. Búscala en el historial.'
            : 'Revisa tu conexión e intenta de nuevo.'
        }
        action={
          <Link to="/admin/imports" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            Volver al historial
          </Link>
        }
      />
    );
  }

  const data = batch.data;
  const withSteps =
    fromWizard ||
    justConfirmed ||
    data.status === ImportStatus.VALIDATING ||
    data.status === ImportStatus.VALID ||
    data.status === ImportStatus.IMPORTING;

  function handleConfirm() {
    confirm.mutate(id, {
      onSuccess: () => setJustConfirmed(true),
      onError: (error) => toastApiError(error),
      onSettled: () => setDialogOpen(false),
    });
  }

  function handleRetry() {
    retry.mutate(id, { onError: (error) => toastApiError(error) });
  }

  const uploaded = `Subida el ${formatBogotaDateTime(data.createdAt)} · ${pluralize(data.totalRows, 'fila', 'filas')}`;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={withSteps ? `Carga ${data.fileName}` : data.fileName}
        meta={
          withSteps ? (
            <span>{uploaded}</span>
          ) : (
            <>
              <ImportStatusBadge status={data.status} />
              <span>{uploaded}</span>
            </>
          )
        }
        back={{ to: '/admin/imports', label: 'Volver al historial' }}
      />

      <div className="flex w-full flex-col gap-5 text-[15px]">
        {withSteps ? (
          <StepsView
            batch={data}
            confirmStep={confirmStep}
            saving={confirm.isPending}
            retrying={retry.isPending}
            onContinue={() => setConfirmStep(true)}
            onBack={() => setConfirmStep(false)}
            onAskConfirm={() => setDialogOpen(true)}
            onRetry={handleRetry}
          />
        ) : (
          <HistoryView batch={data} retrying={retry.isPending} onRetry={handleRetry} />
        )}
      </div>

      <ConfirmImportDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        fileName={data.fileName}
        studentCount={data.newCount + data.updateCount}
        forecast={data.invitationsForecast}
        pending={confirm.isPending}
        onConfirm={handleConfirm}
      />
    </div>
  );
}

interface StepsViewProps {
  batch: ImportBatchDetail;
  confirmStep: boolean;
  saving: boolean;
  retrying: boolean;
  onContinue: () => void;
  onBack: () => void;
  onAskConfirm: () => void;
  onRetry: () => void;
}

/** La carga como asistente: un paso según el estado del lote. */
function StepsView({
  batch,
  confirmStep,
  saving,
  retrying,
  onContinue,
  onBack,
  onAskConfirm,
  onRetry,
}: StepsViewProps) {
  const counts = [
    { label: 'Filas leídas', value: batch.totalRows },
    { label: 'Estudiantes nuevos', value: batch.newCount },
    { label: 'Ya existen y se actualizan', value: batch.updateCount },
  ];

  // El trabajo se perdió en la cola: sin esto la pantalla se quedaría girando para siempre.
  if (batch.stalled) {
    return (
      <>
        <ImportStepper current={batch.status === ImportStatus.VALIDATING ? 3 : 4} />
        <ImportStepCard
          step={batch.status === ImportStatus.VALIDATING ? 3 : 4}
          title={batch.status === ImportStatus.VALIDATING ? 'Revisa' : 'Confirma'}
        >
          <ImportNotice tone="warning" title="La carga se detuvo">
            <p>El proceso se interrumpió antes de terminar. Inténtalo de nuevo para continuar.</p>
          </ImportNotice>
          <FailedActions canRetry retrying={retrying} onRetry={onRetry} />
        </ImportStepCard>
      </>
    );
  }

  if (batch.status === ImportStatus.VALIDATING) {
    return (
      <>
        <ImportStepper current={3} />
        <ImportReviewing
          fileName={batch.fileName}
          totalRows={batch.totalRows}
          progress={batch.progress}
        />
      </>
    );
  }

  if (batch.status === ImportStatus.INVALID) {
    return (
      <>
        <ImportStepper current={3} />
        <ImportStepCard step={3} title="Revisa">
          <ImportNotice tone="danger" title={errorsTitle(batch)}>
            <p className="text-danger-700">
              No se guardó ningún estudiante. Corrige el archivo y súbelo otra vez: la carga es de
              todo o nada.
            </p>
          </ImportNotice>
          <p className="flex flex-wrap gap-x-5 gap-y-2 text-text-secondary">
            <span>
              <strong className="text-baq-blue-600">{batch.totalRows}</strong> filas leídas
            </span>
            <span>
              <strong className="text-danger-700">{batch.errorCount}</strong>{' '}
              {batch.errorCount === 1 ? 'error' : 'errores'}
            </span>
          </p>
          <ImportErrorsTable errors={batch.errors} />
          <ErrorsActions batchId={batch.id} />
        </ImportStepCard>
      </>
    );
  }

  if (saving || batch.status === ImportStatus.IMPORTING) {
    return (
      <>
        <ImportStepper current={4} />
        <ImportStepCard step={4} title="Confirma">
          {/* Al confirmar, el lote aún trae el 100 % de la revisión: esperamos al de la importación. */}
          <SavingProgress
            progress={batch.status === ImportStatus.IMPORTING ? batch.progress : undefined}
          />
        </ImportStepCard>
      </>
    );
  }

  if (batch.status === ImportStatus.VALID && !confirmStep) {
    return (
      <>
        <ImportStepper current={3} />
        <ImportStepCard step={3} title="Revisa">
          <ImportNotice
            tone="success"
            title={`Archivo válido: ${pluralize(batch.totalRows, 'fila lista', 'filas listas')}`}
          >
            <p>No encontramos errores. Todavía no se guardó nada.</p>
          </ImportNotice>
          <ImportCounts items={counts} />
          <HideInSupport>
            <div className="flex flex-wrap gap-2.5">
              <Link to={NEW_IMPORT} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
                Subir otro archivo
              </Link>
              <Button size="lg" onClick={onContinue}>
                Continuar
              </Button>
            </div>
          </HideInSupport>
        </ImportStepCard>
      </>
    );
  }

  if (batch.status === ImportStatus.VALID) {
    const split = batch.invitationsForecast;
    return (
      <>
        <ImportStepper current={4} />
        <ImportStepCard step={4} title="Confirma">
          <p className="leading-normal text-text-secondary">
            Esto es lo que se va a guardar de{' '}
            <strong className="wrap-anywhere text-baq-blue-600">{batch.fileName}</strong>:
          </p>
          <ImportCounts items={counts} />
          {split ? (
            <p className="leading-normal text-text-secondary">
              {split.later > 0
                ? `Las invitaciones salen por correo: hoy se envían ${split.today} y las otras ${split.later} salen otro día por el límite diario.`
                : 'Las invitaciones salen hoy por correo.'}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2.5">
            <Button variant="outline" size="lg" onClick={onBack}>
              Atrás
            </Button>
            <Button variant="accent" size="lg" onClick={onAskConfirm}>
              <CircleCheck aria-hidden="true" />
              Confirmar importación
            </Button>
          </div>
        </ImportStepCard>
      </>
    );
  }

  if (batch.status === ImportStatus.IMPORTED) {
    const invitations = invitationsStatusText(batch);
    return (
      <>
        <ImportStepper current={5} />
        <ImportStepCard done title="Listo">
          <ImportNotice tone="success" title="Importación lista">
            <p>
              Se guardaron {pluralize(batch.importedCount, 'estudiante', 'estudiantes')}:{' '}
              {importedBreakdown(batch)}.
            </p>
          </ImportNotice>
          {invitations ? <p className="leading-normal text-text-secondary">{invitations}</p> : null}
          <div className="flex flex-wrap gap-2.5">
            <HideInSupport>
              <RetryInvitationsButton batch={batch} />
              <Link to={NEW_IMPORT} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
                Hacer otra carga
              </Link>
            </HideInSupport>
            <Link to="/admin/imports" className={buttonVariants({ size: 'lg' })}>
              Ver historial
            </Link>
          </div>
          <p>
            <Link
              to="/admin/students"
              className="font-semibold text-baq-blue-600 underline underline-offset-4"
            >
              Ver estudiantes importados
            </Link>
          </p>
        </ImportStepCard>
      </>
    );
  }

  // FAILED: no se guardó nada, la transacción se revirtió completa.
  return (
    <>
      <ImportStepper current={4} />
      <ImportStepCard step={4} title="Confirma">
        <FailedNotice canRetry={canRetryImport(batch)} />
        <FailedActions canRetry={canRetryImport(batch)} retrying={retrying} onRetry={onRetry} />
      </ImportStepCard>
    </>
  );
}

/** Una carga terminada vista desde el historial, sin pasos. */
function HistoryView({
  batch,
  retrying,
  onRetry,
}: {
  batch: ImportBatchDetail;
  retrying: boolean;
  onRetry: () => void;
}) {
  if (batch.status === ImportStatus.IMPORTED) {
    return (
      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ImportResultCard batch={batch} />
        <ImportStepCard title="Línea de tiempo">
          <ImportTimeline events={importTimeline(batch)} />
        </ImportStepCard>
      </div>
    );
  }

  if (batch.status === ImportStatus.INVALID) {
    const rowsWithErrors = countRowsWithErrors(batch.errors);
    return (
      <div className="flex flex-col gap-4 text-[15px]">
        <ImportNotice tone="danger" title={errorsTitle(batch)}>
          <p className="text-danger-700">
            No se guardó ningún estudiante. Corrige el archivo y súbelo otra vez.
          </p>
        </ImportNotice>
        <p className="text-text-secondary">
          {pluralize(batch.totalRows, 'fila leída', 'filas leídas')} ·{' '}
          {pluralize(batch.totalRows - rowsWithErrors, 'correcta', 'correctas')} · {rowsWithErrors}{' '}
          con errores
        </p>
        <ImportErrorsTable errors={batch.errors} />
        <ErrorsActions batchId={batch.id} />
      </div>
    );
  }

  // FAILED (los demás estados siempre se ven con pasos).
  const facts = [
    { label: 'Archivo', value: batch.fileName },
    ...(batch.uploadedByEmail ? [{ label: 'Subido por', value: batch.uploadedByEmail }] : []),
    { label: 'Fecha', value: formatBogotaDateTime(batch.createdAt) },
    { label: 'Filas leídas', value: batch.totalRows },
  ];
  return (
    <Card className="gap-4 p-5 text-[15px]">
      <FailedNotice canRetry={canRetryImport(batch)} />
      <ImportCounts items={facts} />
      <FailedActions canRetry={canRetryImport(batch)} retrying={retrying} onRetry={onRetry} />
    </Card>
  );
}

/** "Descargar errores" y "Subir otro archivo", para un lote con errores. */
function ErrorsActions({ batchId }: { batchId: string }) {
  const [downloading, setDownloading] = useState(false);
  const readOnly = useReadOnly();

  async function handleDownload() {
    setDownloading(true);
    try {
      await downloadImportErrors(batchId);
    } catch (error) {
      toastApiError(error);
    } finally {
      setDownloading(false);
    }
  }

  // La API responde 403 a este archivo en modo soporte.
  if (readOnly) {
    return (
      <DownloadLockedNote>
        La descarga de errores no está disponible en modo soporte porque trae datos personales de
        estudiantes.
      </DownloadLockedNote>
    );
  }

  return (
    <div className="flex flex-wrap gap-2.5">
      <Button variant="outline" size="lg" disabled={downloading} onClick={handleDownload}>
        <Download aria-hidden="true" />
        Descargar errores
      </Button>
      <Link to={NEW_IMPORT} className={buttonVariants({ size: 'lg' })}>
        <Upload aria-hidden="true" />
        Subir otro archivo
      </Link>
    </div>
  );
}

/** Barra de "Guardando estudiantes…". Sin `progress` no dice porcentaje. */
function SavingProgress({ progress }: { progress?: number }) {
  return (
    <div className="flex flex-col gap-3.5 py-2">
      <div role="status" className="flex items-center gap-3">
        <LoaderCircle
          className="size-7 shrink-0 animate-spin text-baq-blue-600"
          aria-hidden="true"
        />
        <div>
          <p className="font-semibold">Guardando estudiantes…</p>
          <p className="text-text-secondary">Esto puede tardar un momento. No cierres la página.</p>
        </div>
      </div>
      {progress !== undefined ? (
        <ImportProgressBar label="Avance de la importación" progress={progress} />
      ) : null}
    </div>
  );
}

function FailedNotice({ canRetry }: { canRetry: boolean }) {
  return (
    <ImportNotice tone="danger" title="No se pudo guardar la importación">
      <p className="text-danger-700">
        {canRetry
          ? 'No se guardó ningún estudiante. Ocurrió un problema al procesar el archivo; puedes intentarlo de nuevo. Si vuelve a pasar, avisa a soporte con el nombre del archivo.'
          : 'No se guardó ningún estudiante. Algunos documentos o correos se registraron después de revisar el archivo. Súbelo otra vez para revisarlo con los datos actuales.'}
      </p>
    </ImportNotice>
  );
}

function FailedActions({
  canRetry,
  retrying,
  onRetry,
}: {
  canRetry: boolean;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <HideInSupport>
      <div className="flex flex-wrap gap-2.5">
        <Link to={NEW_IMPORT} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          <Upload aria-hidden="true" />
          Subir otro archivo
        </Link>
        {canRetry ? (
          <Button size="lg" disabled={retrying} onClick={onRetry}>
            Intentar de nuevo
          </Button>
        ) : null}
      </div>
    </HideInSupport>
  );
}

function errorsTitle(batch: ImportBatchDetail): string {
  const rows = countRowsWithErrors(batch.errors);
  return `El archivo tiene ${pluralize(batch.errorCount, 'error', 'errores')} en ${pluralize(rows, 'fila', 'filas')}`;
}

function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}
