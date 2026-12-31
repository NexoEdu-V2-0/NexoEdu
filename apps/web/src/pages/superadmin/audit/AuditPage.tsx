import { AccessMode, type AuditLogItem } from '@nexoedu/shared';
import { RefreshCw, ScrollText, SearchX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, DataTablePagination, type DataTableColumn } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuditLogs } from '@/features/audit/api';
import {
  auditActionLabel,
  auditActionOptions,
  auditActor,
  auditDate,
  isAlertAction,
  isAuditDay,
  isRangeInverted,
  parseAuditParams,
  type AuditFilterKey,
} from '@/features/audit/audit.rules';
import { useScopeTenants } from '@/features/campaigns/api';
import {
  totalPages,
  updateListPage,
  updateListPageSize,
  updateListSearch,
} from '@/features/tenants/tenants.rules';
import { toastApiError } from '@/lib/api/errors';

const columns: DataTableColumn<AuditLogItem>[] = [
  { key: 'createdAt', header: 'Fecha', render: (item) => <When item={item} /> },
  { key: 'actor', header: 'Usuario', render: (item) => <Actor item={item} /> },
  { key: 'action', header: 'Acción', render: (item) => <Action item={item} /> },
  {
    key: 'tenant',
    header: 'Institución',
    render: (item) => <span className="wrap-anywhere whitespace-normal">{schoolName(item)}</span>,
  },
  {
    // Van juntos para que la tabla quepa en un portátil sin deslizarla.
    key: 'request',
    header: 'IP e id de petición',
    render: (item) => (
      <div className="flex w-40 flex-col whitespace-normal">
        <Code value={item.ip} />
        {item.correlationId ? (
          <span className="text-text-muted">
            <Code value={item.correlationId} />
          </span>
        ) : null}
      </div>
    ),
  },
];

/**
 * Auditoría del distrito (`/superadmin/audit`, HU-16F): quién hizo qué, en qué
 * colegio, cuándo y desde dónde. Es solo de consulta: los registros no se
 * editan ni se borran. Los filtros viven en la URL.
 */
export function AuditPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const params = parseAuditParams(searchParams);
  const logs = useAuditLogs(params);
  const schools = useScopeTenants(true);
  const inverted = isRangeInverted(params);

  useEffect(() => {
    if (logs.error) toastApiError(logs.error);
  }, [logs.error]);

  function changeFilter(key: AuditFilterKey, value: string) {
    setSearchParams((current) => updateListSearch(current, { [key]: value }));
  }

  const hasFilters = Boolean(params.tenantId || params.action || params.from || params.to);
  const clearButton = (
    <Button variant="outline" size="lg" onClick={() => setSearchParams({})}>
      Limpiar filtros
    </Button>
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Auditoría"
        meta="Acciones sensibles de toda la plataforma, de la más reciente a la más antigua."
        actions={
          <Button
            variant="outline"
            size="lg"
            disabled={logs.isFetching || inverted}
            onClick={() => logs.refetch()}
          >
            <RefreshCw aria-hidden="true" />
            Actualizar
          </Button>
        }
      />
      <div className="flex w-full flex-col gap-5">
        <div className="grid items-start gap-3 *:min-w-0 sm:grid-cols-2 xl:grid-cols-4">
          <FormField label="Institución" htmlFor="audit-school">
            <Select
              value={params.tenantId ?? ''}
              onValueChange={(value) => changeFilter('tenantId', value ?? '')}
            >
              <SelectTrigger id="audit-school" className="w-full">
                <SelectValue>
                  {params.tenantId
                    ? (schools.data?.find((school) => school.id === params.tenantId)?.name ??
                      'Institución elegida')
                    : 'Todas las instituciones'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Todas las instituciones</SelectItem>
                {schools.data?.map((school) => (
                  <SelectItem key={school.id} value={school.id}>
                    {school.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Acción" htmlFor="audit-action">
            <Select
              value={params.action ?? ''}
              onValueChange={(value) => changeFilter('action', value ?? '')}
            >
              <SelectTrigger id="audit-action" className="w-full">
                <SelectValue>
                  {params.action ? auditActionLabel(params.action) : 'Todas las acciones'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Todas las acciones</SelectItem>
                {auditActionOptions().map((group) => (
                  <SelectGroup key={group.label} className="p-0">
                    <SelectLabel>{group.label}</SelectLabel>
                    {group.actions.map((action) => (
                      <SelectItem key={action} value={action}>
                        {auditActionLabel(action)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <DayFilter
            id="audit-from"
            label="Desde"
            value={params.from ?? ''}
            error={inverted ? 'Debe ser anterior o igual a «Hasta».' : undefined}
            onChange={(value) => changeFilter('from', value)}
          />
          <DayFilter
            id="audit-to"
            label="Hasta"
            value={params.to ?? ''}
            onChange={(value) => changeFilter('to', value)}
          />
        </div>

        {inverted ? (
          <EmptyState
            icon={<SearchX aria-hidden="true" />}
            title="Revisa las fechas"
            description="La fecha inicial es posterior a la final."
            action={clearButton}
          />
        ) : logs.isPending ? (
          <div className="flex flex-col gap-2" aria-label="Cargando la auditoría">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : logs.isError ? (
          <EmptyState
            title="No pudimos cargar la auditoría"
            description="Revisa tu conexión e intenta de nuevo."
            action={
              <Button variant="outline" size="lg" onClick={() => logs.refetch()}>
                Reintentar
              </Button>
            }
          />
        ) : logs.data.total === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={<SearchX aria-hidden="true" />}
              title="No hay registros con esos filtros"
              description="Amplía las fechas o quita algún filtro."
              action={clearButton}
            />
          ) : (
            <EmptyState
              icon={<ScrollText aria-hidden="true" />}
              title="Aún no hay registros"
              description="Las acciones sensibles aparecerán aquí a medida que ocurran."
            />
          )
        ) : (
          <>
            <div className="hidden lg:block">
              <DataTable
                columns={columns}
                rows={logs.data.items}
                rowKey={(item) => item.id}
                emptyMessage="Esta página ya no tiene registros."
              />
            </div>
            <AuditCardList items={logs.data.items} />
            <DataTablePagination
              page={logs.data.page}
              totalPages={totalPages(logs.data.total, logs.data.pageSize)}
              pageSize={logs.data.pageSize}
              total={logs.data.total}
              onPageChange={(page) => setSearchParams((current) => updateListPage(current, page))}
              onPageSizeChange={(size) =>
                setSearchParams((current) => updateListPageSize(current, size))
              }
            />
          </>
        )}
      </div>
    </div>
  );
}

interface DayFilterProps {
  id: string;
  label: string;
  /** Día que está en la URL, o vacío. */
  value: string;
  error?: string;
  onChange: (value: string) => void;
}

/**
 * Filtro de fecha. Guarda aparte lo que se está escribiendo y solo filtra cuando
 * la fecha está completa; si no, el campo se borraría a mitad de año.
 */
function DayFilter({ id, label, value, error, onChange }: DayFilterProps) {
  const [draft, setDraft] = useState(value);
  const [applied, setApplied] = useState(value);
  // El filtro también cambia desde afuera: "Limpiar filtros" o el botón atrás.
  if (applied !== value) {
    setApplied(value);
    setDraft(value);
  }

  function change(next: string) {
    setDraft(next);
    if (next === '' || isAuditDay(next)) onChange(next);
  }

  return (
    <FormField label={label} htmlFor={id} error={error}>
      <Input
        id={id}
        type="date"
        aria-invalid={!!error}
        value={draft}
        onChange={(event) => change(event.target.value)}
      />
    </FormField>
  );
}

/** La auditoría en pantallas angostas: una tarjeta por registro en vez de la tabla. */
function AuditCardList({ items }: { items: AuditLogItem[] }) {
  return (
    <ul aria-label="Registros de auditoría" className="flex flex-col gap-2.5 lg:hidden">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex flex-col gap-2.5 rounded-xl border border-border-subtle bg-white px-3.5 py-3 text-[15px]"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <Action item={item} />
            <When item={item} />
          </div>
          <Actor item={item} />
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
            <dt className="text-text-muted">Institución</dt>
            <dd className="wrap-anywhere">{schoolName(item)}</dd>
            <dt className="text-text-muted">IP</dt>
            <dd>
              <Code value={item.ip} />
            </dd>
            <dt className="text-text-muted">Id de petición</dt>
            <dd>
              <Code value={item.correlationId} />
            </dd>
          </dl>
        </li>
      ))}
    </ul>
  );
}

function When({ item }: { item: AuditLogItem }) {
  const { date, time } = auditDate(item.createdAt);
  return (
    <time dateTime={item.createdAt} className="block whitespace-nowrap">
      <span className="block">{date}</span>
      <span className="block text-sm text-text-muted">{time}</span>
    </time>
  );
}

function Actor({ item }: { item: AuditLogItem }) {
  const { name, role } = auditActor(item);
  return (
    <div className="whitespace-normal">
      <span className="block font-semibold wrap-anywhere">{name}</span>
      {role ? <span className="block text-sm text-text-muted">{role}</span> : null}
    </div>
  );
}

function Action({ item }: { item: AuditLogItem }) {
  return (
    <div className="flex flex-col items-start gap-1 whitespace-normal">
      {isAlertAction(item.action) ? (
        <Badge variant="red" className="whitespace-normal">
          {auditActionLabel(item.action)}
        </Badge>
      ) : (
        <span className="wrap-anywhere">{auditActionLabel(item.action)}</span>
      )}
      {item.accessMode === AccessMode.CONTEXTUAL_ACCESS ? (
        <Badge variant="yellow">Modo soporte</Badge>
      ) : null}
    </div>
  );
}

/** Dato técnico (IP o id) en letra monoespaciada; se parte si no cabe. */
function Code({ value }: { value: string | null }) {
  if (!value) return <span>—</span>;
  return <span className="font-mono text-[13px] break-all">{value}</span>;
}

/** Colegio de la fila; las acciones de la Alcaldía no pertenecen a ninguno. */
function schoolName(item: AuditLogItem): string {
  return item.tenantName ?? item.tenantId ?? '—';
}
