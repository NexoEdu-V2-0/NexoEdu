import { TenantStatus, type TenantSummary } from '@nexoedu/shared';
import { Eye, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, buttonVariants } from '@/components/ui/button';
import { DataTable, DataTablePagination, type DataTableColumn } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogs } from '@/features/catalogs/api';
import { useTenants } from '@/features/tenants/api';
import { TenantStatusBadge } from '@/features/tenants/TenantStatusBadge';
import {
  TENANT_STATUS_LABELS,
  formatTenantDate,
  parseTenantListParams,
  totalPages,
  updateListSearch,
} from '@/features/tenants/tenants.rules';
import { toastApiError } from '@/lib/api/errors';

// Esperamos a que la persona deje de escribir antes de buscar, para no
// mandar una petición por cada letra.
const SEARCH_DEBOUNCE_MS = 300;

const columns: DataTableColumn<TenantSummary>[] = [
  {
    key: 'name',
    header: 'Colegio',
    render: (tenant) => <span className="font-medium text-baq-blue-600">{tenant.name}</span>,
  },
  { key: 'daneCode', header: 'Código DANE', render: (tenant) => tenant.daneCode },
  { key: 'locality', header: 'Localidad', render: (tenant) => tenant.locality.name },
  {
    key: 'status',
    header: 'Estado',
    render: (tenant) => <TenantStatusBadge status={tenant.status} />,
  },
  {
    key: 'createdAt',
    header: 'Registrado',
    render: (tenant) => formatTenantDate(tenant.createdAt),
  },
  {
    key: 'actions',
    header: 'Acciones',
    render: (tenant) => (
      <Link
        to={`/superadmin/schools/${tenant.id}`}
        aria-label={`Ver ${tenant.name}`}
        className="inline-flex min-h-8 items-center gap-1.5 rounded-sm font-semibold whitespace-nowrap text-baq-blue-600 underline-offset-4 outline-none hover:text-baq-blue-500 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Eye className="size-4" aria-hidden="true" />
        Ver
      </Link>
    ),
  },
];

/**
 * Lista de colegios del superadmin (`/superadmin/schools`), su página de inicio.
 *
 * Los filtros viven en la URL (`?search=…&status=…&localityId=…&page=…`), así
 * la lista se puede compartir y sobrevive a una recarga o al botón atrás.
 */
export function SchoolsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const params = parseTenantListParams(searchParams);
  const tenants = useTenants(params);
  const catalogs = useCatalogs();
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
    if (tenants.error) toastApiError(tenants.error);
  }, [tenants.error]);

  function changeFilter(key: 'status' | 'localityId', value: string) {
    setSearchParams((current) => updateListSearch(current, { [key]: value }));
  }

  function changePage(page: number) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set('page', String(page));
      return next;
    });
  }

  const hasFilters = Boolean(params.search || params.status || params.localityId);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Colegios"
        meta={<span>Registra y administra los colegios del distrito.</span>}
        actions={
          <Link to="/superadmin/schools/new" className={buttonVariants({ size: 'lg' })}>
            <Plus aria-hidden="true" />
            Registrar colegio
          </Link>
        }
      />
      <div className="mx-auto flex w-full min-w-[320px] max-w-[1200px] flex-col gap-5">
        <div className="flex flex-col gap-3 md:flex-row">
          <Input
            type="search"
            aria-label="Buscar por nombre o código DANE"
            placeholder="Buscar por nombre o código DANE"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            className="md:max-w-sm"
          />
          <NativeSelect
            aria-label="Estado"
            className="w-full md:w-48"
            value={params.status ?? ''}
            onChange={(event) => changeFilter('status', event.target.value)}
          >
            <NativeSelectOption value="">Todos los estados</NativeSelectOption>
            {Object.values(TenantStatus).map((status) => (
              <NativeSelectOption key={status} value={status}>
                {TENANT_STATUS_LABELS[status]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="Localidad"
            className="w-full md:w-56"
            value={params.localityId ?? ''}
            onChange={(event) => changeFilter('localityId', event.target.value)}
          >
            <NativeSelectOption value="">Todas las localidades</NativeSelectOption>
            {catalogs.data?.localities.map((locality) => (
              <NativeSelectOption key={locality.id} value={locality.id}>
                {locality.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>

        {tenants.isPending ? (
          <div className="flex flex-col gap-2" aria-label="Cargando colegios">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : tenants.isError ? (
          <EmptyState
            title="No pudimos cargar los colegios"
            description="Revisa tu conexión e intenta de nuevo."
            action={
              <Button variant="outline" onClick={() => tenants.refetch()}>
                Reintentar
              </Button>
            }
          />
        ) : tenants.data.items.length === 0 ? (
          hasFilters ? (
            <EmptyState
              title="Ningún colegio coincide"
              description="Prueba con otra búsqueda o quita algún filtro."
            />
          ) : (
            <EmptyState
              title="Aún no hay colegios"
              description="Registra el primero para empezar."
              action={
                <Link to="/superadmin/schools/new" className={buttonVariants()}>
                  Registrar colegio
                </Link>
              }
            />
          )
        ) : (
          <>
            <DataTable columns={columns} rows={tenants.data.items} rowKey={(tenant) => tenant.id} />
            <DataTablePagination
              page={tenants.data.page}
              totalPages={totalPages(tenants.data.total, tenants.data.pageSize)}
              onPageChange={changePage}
            />
          </>
        )}
      </div>
    </div>
  );
}
