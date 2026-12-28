import { ExitRequestStatus, type ExitRequestItem } from '@nexoedu/shared';
import {
  ArrowRightLeft,
  CalendarDays,
  CircleCheck,
  Eye,
  SearchX,
  Settings,
  UserRound,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { DataTable, DataTablePagination, type DataTableColumn } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { InitialsAvatar } from '@/components/ui/initials-avatar';
import { ListCard, ListCardDivider, ListCardGrid, ListCardRow } from '@/components/ui/list-card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useExitRequests } from '@/features/exit-requests/api';
import { ExitRequestDialog } from '@/features/exit-requests/components/ExitRequestDialog';
import { ExitStatusBadge } from '@/features/exit-requests/components/ExitStatusBadge';
import {
  EXIT_KIND_VIEW,
  EXIT_STATUS_VIEW,
  parseExitRequestParams,
} from '@/features/exit-requests/exit-requests.rules';
import {
  totalPages,
  updateListPage,
  updateListPageSize,
  updateListSearch,
} from '@/features/tenants/tenants.rules';
import { toastApiError } from '@/lib/api/errors';
import { formatBogotaDate } from '@/lib/dates';
import { personInitials } from '@/lib/initials';
import { useMediaQuery } from '@/lib/use-media-query';

/**
 * Solicitudes de traslado y retiro del colegio (`/admin/exit-requests`). Las
 * pendientes salen primero; el filtro de estado vive en la URL.
 */
export function ExitRequestsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const params = parseExitRequestParams(searchParams);
  const requests = useExitRequests(params);
  const [openRequest, setOpenRequest] = useState<ExitRequestItem | null>(null);
  // La tabla solo cabe en pantallas anchas; en celular van tarjetas.
  const isDesktop = useMediaQuery('(min-width: 768px)');

  useEffect(() => {
    if (requests.error) toastApiError(requests.error);
  }, [requests.error]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Traslados y retiros"
        meta={
          <span>
            Responde las solicitudes de tus estudiantes. También puedes retirar a alguien desde su
            ficha.
          </span>
        }
      />
      <section className="flex w-full flex-col gap-4 rounded-2xl border border-border-subtle bg-white p-5 text-[15px]">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
          <h2 className="font-brand text-xl font-semibold text-baq-blue-600">Solicitudes</h2>
          {requests.data ? (
            <span className="text-sm text-text-muted">
              {requests.data.total === 1 ? '1 solicitud' : `${requests.data.total} solicitudes`}
            </span>
          ) : null}
        </div>

        <Select
          value={params.status ?? ''}
          onValueChange={(value) =>
            setSearchParams((current) => updateListSearch(current, { status: value ?? '' }))
          }
        >
          <SelectTrigger aria-label="Estado" className="w-full sm:w-60">
            <SelectValue>
              {params.status ? EXIT_STATUS_VIEW[params.status].label : 'Todos los estados'}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">Todos los estados</SelectItem>
            {Object.values(ExitRequestStatus).map((status) => (
              <SelectItem key={status} value={status}>
                {EXIT_STATUS_VIEW[status].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {requests.isPending ? (
          <div className="flex flex-col gap-2" aria-label="Cargando solicitudes">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        ) : requests.isError ? (
          <EmptyState
            title="No pudimos cargar las solicitudes"
            description="Revisa tu conexión e intenta de nuevo."
            action={
              <Button variant="outline" size="lg" onClick={() => requests.refetch()}>
                Reintentar
              </Button>
            }
          />
        ) : requests.data.items.length === 0 ? (
          params.status ? (
            <EmptyState
              icon={<SearchX aria-hidden="true" />}
              title="No hay solicitudes en ese estado"
              action={
                <Button variant="outline" size="lg" onClick={() => setSearchParams({})}>
                  Ver todas
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<ArrowRightLeft aria-hidden="true" />}
              title="Aún no hay solicitudes"
              description="Cuando un estudiante pida su traslado o retiro, lo verás aquí."
            />
          )
        ) : (
          <>
            {isDesktop ? (
              <DataTable
                columns={requestColumns(setOpenRequest)}
                rows={requests.data.items}
                rowKey={(request) => request.id}
                minWidth={760}
              />
            ) : (
              <RequestCardList requests={requests.data.items} onOpen={setOpenRequest} />
            )}
            <DataTablePagination
              page={requests.data.page}
              totalPages={totalPages(requests.data.total, requests.data.pageSize)}
              pageSize={requests.data.pageSize}
              total={requests.data.total}
              onPageChange={(page) => setSearchParams((current) => updateListPage(current, page))}
              onPageSizeChange={(pageSize) =>
                setSearchParams((current) => updateListPageSize(current, pageSize))
              }
            />
          </>
        )}
      </section>

      {openRequest ? (
        <ExitRequestDialog request={openRequest} onClose={() => setOpenRequest(null)} />
      ) : null}
    </div>
  );
}

type OpenRequest = (request: ExitRequestItem) => void;

function requestColumns(onOpen: OpenRequest): DataTableColumn<ExitRequestItem>[] {
  return [
    {
      key: 'student',
      header: 'Estudiante',
      icon: <UserRound />,
      render: (request) => (
        <div className="flex items-start gap-3">
          <InitialsAvatar initials={studentInitials(request)} size="sm" />
          <StudentName request={request} />
        </div>
      ),
    },
    {
      key: 'kind',
      header: 'Trámite',
      icon: <ArrowRightLeft />,
      render: (request) => EXIT_KIND_VIEW[request.kind].label,
    },
    {
      key: 'createdAt',
      header: 'Fecha',
      icon: <CalendarDays />,
      render: (request) => formatBogotaDate(request.createdAt),
    },
    {
      key: 'status',
      header: 'Estado',
      icon: <CircleCheck />,
      render: (request) => <ExitStatusBadge status={request.status} />,
    },
    {
      key: 'actions',
      header: 'Acciones',
      icon: <Settings />,
      render: (request) => <OpenButton request={request} onOpen={onOpen} />,
    },
  ];
}

/** En el celular, una tarjeta por solicitud en vez de la tabla. */
function RequestCardList({
  requests,
  onOpen,
}: {
  requests: ExitRequestItem[];
  onOpen: OpenRequest;
}) {
  return (
    <ListCardGrid label="Solicitudes">
      {requests.map((request) => (
        <ListCard key={request.id}>
          <div className="flex items-start justify-between gap-3">
            <InitialsAvatar initials={studentInitials(request)} />
            <ExitStatusBadge status={request.status} />
          </div>
          <StudentName request={request} />
          <ListCardDivider />
          <ListCardRow icon={<ArrowRightLeft />}>{EXIT_KIND_VIEW[request.kind].label}</ListCardRow>
          <ListCardRow icon={<CalendarDays />}>{formatBogotaDate(request.createdAt)}</ListCardRow>
          <OpenButton request={request} onOpen={onOpen} />
        </ListCard>
      ))}
    </ListCardGrid>
  );
}

function studentInitials({ student }: ExitRequestItem): string {
  return personInitials(student.firstNames, student.lastNames);
}

function StudentName({ request: { student } }: { request: ExitRequestItem }) {
  return (
    <div className="min-w-0">
      <p className="font-semibold wrap-anywhere">
        {student.firstNames} {student.lastNames}
      </p>
      <p className="text-sm text-text-muted">
        {student.documentTypeCode} {student.documentNumber}
      </p>
    </div>
  );
}

function OpenButton({ request, onOpen }: { request: ExitRequestItem; onOpen: OpenRequest }) {
  const label = request.status === ExitRequestStatus.PENDING ? 'Revisar' : 'Ver detalle';
  return (
    <Button
      variant="text"
      size="inline"
      className="w-fit"
      aria-label={`${label}: ${request.student.firstNames} ${request.student.lastNames}`}
      onClick={() => onOpen(request)}
    >
      <Eye aria-hidden="true" />
      {label}
    </Button>
  );
}
