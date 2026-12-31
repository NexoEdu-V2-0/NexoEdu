import type { ImportBatchSummary } from '@nexoedu/shared';
import { ImportStatus } from '@nexoedu/shared';
import { Eye, FileUp, Plus, Search, SearchX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, buttonVariants } from '@/components/ui/button';
import { DataTable, DataTablePagination, type DataTableColumn } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useImports } from '@/features/imports/api';
import { ImportStatusBadge } from '@/features/imports/components/ImportStatusBadge';
import {
  IMPORT_SORT_OPTIONS,
  IMPORT_STATUS_VIEW,
  formatBogotaDateTime,
  parseImportListParams,
  pluralize,
} from '@/features/imports/imports.rules';
import {
  totalPages,
  updateListPage,
  updateListPageSize,
  updateListSearch,
} from '@/features/tenants/tenants.rules';
import { HideInSupport } from '@/features/support/components/HideInSupport';
import { toastApiError } from '@/lib/api/errors';
import { useReadOnly } from '@/lib/support/use-support-mode';

// Esperamos a que la persona deje de escribir antes de buscar, para no
// mandar una petición por cada letra.
const SEARCH_DEBOUNCE_MS = 300;

// Orden que usa la API cuando no se manda `sort`; por eso no se escribe en la URL.
const DEFAULT_SORT = '-createdAt';

const detailLinkClass =
  'inline-flex min-h-8 items-center gap-1.5 rounded-sm font-semibold whitespace-nowrap text-baq-blue-600 underline-offset-4 outline-none hover:text-baq-blue-500 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50';

const columns: DataTableColumn<ImportBatchSummary>[] = [
  {
    key: 'fileName',
    header: 'Archivo',
    sortable: true,
    render: (batch) => <span className="font-medium wrap-anywhere">{batch.fileName}</span>,
  },
  {
    key: 'createdAt',
    header: 'Fecha',
    sortable: true,
    render: (batch) => (
      <span className="whitespace-nowrap">{formatBogotaDateTime(batch.createdAt, ' ')}</span>
    ),
  },
  {
    key: 'status',
    header: 'Estado',
    render: (batch) => <ImportStatusBadge status={batch.status} />,
  },
  { key: 'totalRows', header: 'Filas', sortable: true, render: (batch) => batch.totalRows },
  { key: 'errorCount', header: 'Errores', sortable: true, render: (batch) => batch.errorCount },
  {
    key: 'actions',
    header: 'Acciones',
    render: (batch) => (
      <Link
        to={`/admin/imports/${batch.id}`}
        aria-label={`Ver detalle de ${batch.fileName}`}
        className={detailLinkClass}
      >
        <Eye className="size-4" aria-hidden="true" />
        Ver detalle
      </Link>
    ),
  },
];

/**
 * Historial de cargas masivas del colegio (`/admin/imports`), con búsqueda,
 * filtro de estado, orden y paginación del servidor.
 *
 * Los filtros viven en la URL, como en la lista de colegios.
 */
export function ImportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const params = parseImportListParams(searchParams);
  const imports = useImports(params);
  // La última carga sale de una consulta aparte, sin filtros: con un filtro puesto,
  // la primera fila de la tabla no sería la última carga del colegio.
  const readOnly = useReadOnly();
  const latest = useImports({ page: 1, pageSize: 1 });
  const [searchText, setSearchText] = useState(params.search ?? '');

  const urlSearch = params.search ?? '';
  useEffect(() => {
    const text = searchText.trim();
    if (text === urlSearch) return;
    const timer = setTimeout(() => {
      setSearchParams((current) => updateListSearch(current, { search: text }), { replace: true });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchText, urlSearch, setSearchParams]);

  useEffect(() => {
    if (imports.error) toastApiError(imports.error);
  }, [imports.error]);

  function changeStatus(value: string) {
    setSearchParams((current) => updateListSearch(current, { status: value }));
  }

  function changeSort(value: string | undefined) {
    setSearchParams((current) =>
      updateListSearch(current, { sort: value === DEFAULT_SORT ? null : (value ?? null) }),
    );
  }

  function changePage(page: number) {
    setSearchParams((current) => updateListPage(current, page));
  }

  function changePageSize(pageSize: number) {
    setSearchParams((current) => updateListPageSize(current, pageSize));
  }

  function clearFilters() {
    setSearchText('');
    setSearchParams({});
  }

  const hasFilters = Boolean(params.search || params.status);
  const lastBatch = latest.data?.items[0];
  const neverImported = latest.data?.total === 0;
  const newImportLink = (
    <HideInSupport>
      <Link to="/admin/imports/new" className={buttonVariants({ size: 'lg' })}>
        <Plus aria-hidden="true" />
        Nueva carga
      </Link>
    </HideInSupport>
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Carga masiva"
        meta={
          neverImported ? (
            <span>
              {readOnly
                ? 'La institución todavía no ha subido archivos.'
                : 'Sube tu primer archivo para agregar estudiantes.'}
            </span>
          ) : lastBatch ? (
            <>
              <span className="wrap-anywhere">
                Última carga: <strong className="text-baq-blue-600">{lastBatch.fileName}</strong>
              </span>
              <ImportStatusBadge status={lastBatch.status} />
              {lastBatch.status === ImportStatus.INVALID ? (
                <Link to={`/admin/imports/${lastBatch.id}`} className={detailLinkClass}>
                  Ver errores
                </Link>
              ) : null}
            </>
          ) : null
        }
        actions={newImportLink}
      />

      <div className="flex w-full flex-col gap-5">
        {neverImported ? (
          <EmptyState
            icon={<FileUp aria-hidden="true" />}
            title={readOnly ? 'Aún no hay cargas' : 'Aún no has hecho cargas'}
            description={
              readOnly
                ? 'Cuando la institución suba su primer archivo, aquí se verá su estado.'
                : 'Cuando subas tu primer archivo, aquí verás su estado, las filas y los errores.'
            }
            action={newImportLink}
          />
        ) : (
          <div className="flex flex-col gap-4 text-[15px]">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
              <h2 className="font-brand text-xl font-semibold text-baq-blue-600">
                Historial de cargas
              </h2>
              {imports.data ? (
                <span className="text-sm text-text-muted">
                  {hasFilters
                    ? pluralize(imports.data.total, 'resultado', 'resultados')
                    : pluralize(imports.data.total, 'carga', 'cargas')}
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-3">
              <div className="relative flex-[2_1_260px]">
                <Search
                  className="pointer-events-none absolute top-2.5 left-3 size-5 text-text-muted"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  aria-label="Buscar por nombre de archivo"
                  placeholder="Buscar por nombre de archivo"
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  className="pl-10"
                />
              </div>
              <Select
                value={params.status ?? ''}
                onValueChange={(value) => changeStatus(value ?? '')}
              >
                <SelectTrigger aria-label="Estado" className="flex-[1_1_180px]">
                  <SelectValue>
                    {params.status ? IMPORT_STATUS_VIEW[params.status].label : 'Todos los estados'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">Todos los estados</SelectItem>
                  {Object.values(ImportStatus).map((status) => (
                    <SelectItem key={status} value={status}>
                      {IMPORT_STATUS_VIEW[status].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {/* En el celular no hay encabezados que pulsar: el orden va en un selector. */}
              <Select
                value={params.sort ?? DEFAULT_SORT}
                onValueChange={(value) => changeSort(value ?? DEFAULT_SORT)}
              >
                <SelectTrigger aria-label="Ordenar por" className="flex-[1_1_100%] md:hidden">
                  <SelectValue>
                    {IMPORT_SORT_OPTIONS.find((o) => o.value === (params.sort ?? DEFAULT_SORT))
                      ?.label ?? IMPORT_SORT_OPTIONS[0]?.label}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {IMPORT_SORT_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {imports.isPending ? (
              <div className="flex flex-col gap-2" aria-label="Cargando historial">
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-11 w-full" />
              </div>
            ) : imports.isError ? (
              <EmptyState
                title="No pudimos cargar el historial"
                description="Revisa tu conexión e intenta de nuevo."
                action={
                  <Button variant="outline" size="lg" onClick={() => imports.refetch()}>
                    Reintentar
                  </Button>
                }
              />
            ) : imports.data.items.length === 0 ? (
              <EmptyState
                icon={<SearchX aria-hidden="true" />}
                title="No encontramos cargas con esos filtros"
                description="Prueba con otro nombre de archivo o con otro estado."
                action={
                  <Button variant="outline" size="lg" onClick={clearFilters}>
                    Limpiar filtros
                  </Button>
                }
              />
            ) : (
              <>
                <div className="hidden md:block">
                  <DataTable
                    columns={columns}
                    rows={imports.data.items}
                    rowKey={(batch) => batch.id}
                    sort={params.sort ?? DEFAULT_SORT}
                    onSortChange={changeSort}
                  />
                </div>
                <ImportCardList batches={imports.data.items} />
                <DataTablePagination
                  page={imports.data.page}
                  totalPages={totalPages(imports.data.total, imports.data.pageSize)}
                  pageSize={imports.data.pageSize}
                  total={imports.data.total}
                  onPageChange={changePage}
                  onPageSizeChange={changePageSize}
                />
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** El historial en el celular: una tarjeta por carga en vez de la tabla. */
function ImportCardList({ batches }: { batches: ImportBatchSummary[] }) {
  return (
    <ul aria-label="Historial de cargas" className="flex flex-col gap-2.5 md:hidden">
      {batches.map((batch) => (
        <li
          key={batch.id}
          className="flex flex-col gap-2 rounded-xl border border-border-subtle bg-white px-3.5 py-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <span className="flex-[1_1_160px] font-semibold wrap-anywhere">{batch.fileName}</span>
            <ImportStatusBadge status={batch.status} />
          </div>
          <dl className="grid grid-cols-3 gap-2 text-sm">
            <div>
              <dt className="text-text-muted">Fecha</dt>
              <dd>{formatBogotaDateTime(batch.createdAt, ' ')}</dd>
            </div>
            <div>
              <dt className="text-text-muted">Filas</dt>
              <dd>{batch.totalRows}</dd>
            </div>
            <div>
              <dt className="text-text-muted">Errores</dt>
              <dd>{batch.errorCount}</dd>
            </div>
          </dl>
          <Link
            to={`/admin/imports/${batch.id}`}
            aria-label={`Ver detalle de ${batch.fileName}`}
            className={detailLinkClass}
          >
            Ver detalle
          </Link>
        </li>
      ))}
    </ul>
  );
}
