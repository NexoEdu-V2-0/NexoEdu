import {
  ExitRequestStatus,
  type MyExitRequestItem,
  type MyExitRequestsResponse,
} from '@nexoedu/shared';
import { ArrowRightLeft, FileText } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCancelExitRequest, useMyExitRequests } from '@/features/exit-requests/api';
import { ExitRequestForm } from '@/features/exit-requests/components/ExitRequestForm';
import { ExitStatusBadge } from '@/features/exit-requests/components/ExitStatusBadge';
import { EXIT_KIND_VIEW } from '@/features/exit-requests/exit-requests.rules';
import { toastApiError } from '@/lib/api/errors';
import { formatBogotaDate } from '@/lib/dates';

/**
 * Trámites del estudiante con su colegio (`/student/requests`): pedir el traslado o
 * el retiro y ver la respuesta.
 */
export function MyRequestsPage() {
  const requests = useMyExitRequests();
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (requests.error) toastApiError(requests.error);
  }, [requests.error]);

  const showForm = creating && requests.data?.canRequest;
  const newRequestButton = (
    <Button size="lg" onClick={() => setCreating(true)}>
      <ArrowRightLeft aria-hidden="true" />
      Solicitar traslado o retiro
    </Button>
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Mis trámites"
        meta={
          <span>Pide aquí tu traslado a otra institución o tu retiro, y mira la respuesta.</span>
        }
        // Sin solicitudes, el botón ya sale en el centro de la página.
        actions={
          requests.data?.canRequest && !showForm && requests.data.items.length > 0
            ? newRequestButton
            : null
        }
      />
      {requests.isPending ? (
        <div className="flex flex-col gap-4" aria-label="Cargando tus trámites">
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
        </div>
      ) : requests.isError ? (
        <EmptyState
          title="No pudimos cargar tus trámites"
          description="Revisa tu conexión e intenta de nuevo."
          action={
            <Button variant="outline" size="lg" onClick={() => requests.refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : showForm ? (
        <ExitRequestForm
          requiresGuardian={requests.data.requiresGuardian}
          onClose={() => setCreating(false)}
        />
      ) : (
        <RequestList requests={requests.data} newRequestButton={newRequestButton} />
      )}
    </div>
  );
}

function RequestList({
  requests: { items, canRequest },
  newRequestButton,
}: {
  requests: MyExitRequestsResponse;
  newRequestButton: ReactNode;
}) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon={<FileText aria-hidden="true" />}
        title="Aún no tienes trámites"
        description={
          canRequest
            ? 'Si te vas a cambiar de institución o a retirar, envía la solicitud desde aquí.'
            : 'Solo un estudiante activo puede pedir su traslado o retiro.'
        }
        action={canRequest ? newRequestButton : undefined}
      />
    );
  }
  return (
    <ul aria-label="Tus solicitudes" className="flex flex-col gap-4">
      {items.map((request) => (
        <li key={request.id}>
          <RequestCard request={request} />
        </li>
      ))}
    </ul>
  );
}

function RequestCard({ request }: { request: MyExitRequestItem }) {
  const cancelRequest = useCancelExitRequest();
  const pending = request.status === ExitRequestStatus.PENDING;

  function cancel() {
    cancelRequest.mutate(request.id, {
      onSuccess: () => toast.success('Solicitud cancelada'),
      onError: toastApiError,
    });
  }

  return (
    <SectionCard
      title={EXIT_KIND_VIEW[request.kind].label}
      description={
        request.closedAt
          ? `Enviada el ${formatBogotaDate(request.createdAt)} · Cerrada el ${formatBogotaDate(request.closedAt)}`
          : `Enviada el ${formatBogotaDate(request.createdAt)}`
      }
      action={<ExitStatusBadge status={request.status} />}
    >
      <div>
        <p className="text-sm text-text-muted">Motivo</p>
        <p className="mt-0.5 whitespace-pre-line wrap-anywhere">{request.reason}</p>
      </div>
      {request.decisionNote ? (
        <Callout tone="danger" title="Respuesta de tu institución:">
          <span className="whitespace-pre-line wrap-anywhere">{request.decisionNote}</span>
        </Callout>
      ) : null}
      {pending ? (
        <>
          <Callout tone="info">
            Tu institución la está revisando. Te avisamos aquí y al correo; mientras tanto sigues
            activo.
          </Callout>
          <div className="flex justify-end">
            <Button variant="outline" size="lg" disabled={cancelRequest.isPending} onClick={cancel}>
              {cancelRequest.isPending ? 'Cancelando…' : 'Cancelar solicitud'}
            </Button>
          </div>
        </>
      ) : null}
    </SectionCard>
  );
}
