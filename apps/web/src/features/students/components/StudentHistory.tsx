import type { CatalogsResponse, ChangeHistoryItem } from '@nexoedu/shared';
import { History } from 'lucide-react';
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, DataTablePagination, type DataTableColumn } from '@/components/ui/data-table';
import { parsePageSize } from '@/components/ui/data-table.rules';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton } from '@/components/ui/skeleton';
import { totalPages, updateListPage, updateListPageSize } from '@/features/tenants/tenants.rules';
import { toastApiError } from '@/lib/api/errors';
import { useStudentHistory } from '../api';
import {
  CHANGE_SOURCE_VIEW,
  historyAuthor,
  historyDate,
  historyFieldLabel,
  historyValue,
} from '../history.rules';

/** Propiedades de {@link StudentHistory}. */
export interface StudentHistoryProps {
  studentId: string;
  /** Para mostrar los códigos e ids con su nombre. */
  catalogs: CatalogsResponse;
}

/**
 * Pestaña "Historial" del detalle del estudiante (HU-32F): tabla en escritorio y
 * tarjetas en el celular. La página vive en la URL, como en las demás listas.
 */
export function StudentHistory({ studentId, catalogs }: StudentHistoryProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = Number(searchParams.get('page'));
  const history = useStudentHistory(studentId, {
    page: Number.isInteger(requested) && requested > 0 ? requested : 1,
    pageSize: parsePageSize(searchParams),
  });

  useEffect(() => {
    if (history.error) toastApiError(history.error);
  }, [history.error]);

  return (
    <SectionCard
      title="Historial de cambios"
      description="Del cambio más reciente al más antiguo. Cada fila es un dato que cambió."
    >
      {history.isPending ? (
        <div className="flex flex-col gap-2" aria-label="Cargando historial">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : history.isError ? (
        <EmptyState
          title="No pudimos cargar el historial"
          description="Revisa tu conexión e intenta de nuevo."
          action={
            <Button variant="outline" size="lg" onClick={() => void history.refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : history.data.total === 0 ? (
        <EmptyState
          icon={<History />}
          title="Aún no hay cambios"
          description="Cuando la institución, el estudiante o una carga masiva cambien un dato, lo verás aquí con quién lo hizo y cuándo."
        />
      ) : (
        <>
          <div className="hidden md:block">
            <DataTable
              columns={historyColumns(catalogs)}
              rows={history.data.items}
              rowKey={(item) => item.id}
              minWidth={760}
            />
          </div>
          <ul aria-label="Historial de cambios" className="flex flex-col gap-2.5 md:hidden">
            {history.data.items.map((item) => (
              <HistoryCard key={item.id} item={item} catalogs={catalogs} />
            ))}
          </ul>
          <DataTablePagination
            page={history.data.page}
            totalPages={totalPages(history.data.total, history.data.pageSize)}
            pageSize={history.data.pageSize}
            summary={history.data.total === 1 ? '1 cambio' : `${history.data.total} cambios`}
            total={history.data.total}
            onPageChange={(page) => setSearchParams((current) => updateListPage(current, page))}
            onPageSizeChange={(size) =>
              setSearchParams((current) => updateListPageSize(current, size))
            }
          />
        </>
      )}
    </SectionCard>
  );
}

function historyColumns(catalogs: CatalogsResponse): DataTableColumn<ChangeHistoryItem>[] {
  return [
    {
      key: 'changedAt',
      header: 'Fecha',
      render: (item) => {
        const { date, time } = historyDate(item.changedAt);
        return (
          <>
            {date}
            <span className="block text-[13px] text-text-muted">{time}</span>
          </>
        );
      },
    },
    {
      key: 'field',
      header: 'Campo',
      render: (item) => <span className="font-semibold">{historyFieldLabel(item.field)}</span>,
    },
    {
      key: 'oldValue',
      header: 'Antes',
      render: (item) => <OldValue value={historyValue(item.field, item.oldValue, catalogs)} />,
    },
    {
      key: 'newValue',
      header: 'Después',
      render: (item) => <NewValue value={historyValue(item.field, item.newValue, catalogs)} />,
    },
    {
      key: 'changedBy',
      header: 'Quién',
      render: (item) => {
        const author = historyAuthor(item.changedBy);
        return (
          <span className="whitespace-normal">
            <span className="font-semibold wrap-anywhere">{author.name}</span>
            {author.role ? (
              <span className="block text-[13px] text-text-muted">{author.role}</span>
            ) : null}
          </span>
        );
      },
    },
    { key: 'source', header: 'Origen', render: (item) => <SourceBadge item={item} /> },
  ];
}

/** Un cambio en el celular. */
function HistoryCard({ item, catalogs }: { item: ChangeHistoryItem; catalogs: CatalogsResponse }) {
  const { date, time } = historyDate(item.changedAt);
  const author = historyAuthor(item.changedBy);
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-border-subtle px-3.5 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-bold">{historyFieldLabel(item.field)}</p>
        <SourceBadge item={item} />
      </div>
      <div className="flex flex-col gap-0.5">
        <span>
          <span className="text-[13px] text-text-muted">Antes · </span>
          <OldValue value={historyValue(item.field, item.oldValue, catalogs)} />
        </span>
        <span>
          <span className="text-[13px] text-text-muted">Después · </span>
          <NewValue value={historyValue(item.field, item.newValue, catalogs)} />
        </span>
      </div>
      <p className="text-[13px] wrap-anywhere text-text-secondary">
        {date}, {time} · {author.name}
        {author.role ? ` (${author.role.toLowerCase()})` : ''}
      </p>
    </li>
  );
}

function OldValue({ value }: { value: string | null }) {
  if (value === null) return <span className="text-text-muted">—</span>;
  return <del className="wrap-anywhere whitespace-normal text-text-muted">{value}</del>;
}

function NewValue({ value }: { value: string | null }) {
  if (value === null) return <span className="text-text-muted">—</span>;
  return <span className="font-semibold wrap-anywhere whitespace-normal">{value}</span>;
}

function SourceBadge({ item }: { item: ChangeHistoryItem }) {
  const { label, badge } = CHANGE_SOURCE_VIEW[item.source];
  return <Badge variant={badge}>{label}</Badge>;
}
