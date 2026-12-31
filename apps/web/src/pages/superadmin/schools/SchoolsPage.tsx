import { TenantStatus, type TenantSummary } from '@nexoedu/shared';
import {
  CalendarDays,
  ChevronRight,
  CircleCheck,
  IdCard,
  MapPin,
  Plus,
  School,
  Settings,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { DataTable, DataTablePagination, type DataTableColumn } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { ListCard, ListCardDivider, ListCardGrid, ListCardRow } from '@/components/ui/list-card';
import { ListViewToggle, type ListView } from '@/components/ui/list-view-toggle';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogs } from '@/features/catalogs/api';
import { useTenants } from '@/features/tenants/api';
import { NewSchoolDialog } from '@/features/tenants/components/NewSchoolDialog';
import { SchoolMark } from '@/features/tenants/components/SchoolMark';
import { TenantStatusBadge } from '@/features/tenants/TenantStatusBadge';
import {
  TENANT_STATUS_LABELS,
  formatTenantDate,
  parseTenantListParams,
  totalPages,
  updateListPage,
  updateListPageSize,
  updateListSearch,
} from '@/features/tenants/tenants.rules';
import { toastApiError } from '@/lib/api/errors';
import { useMediaQuery } from '@/lib/use-media-query';

// Esperamos a que la persona deje de escribir antes de buscar, para no
// mandar una petición por cada letra.
const SEARCH_DEBOUNCE_MS = 300;

// Mismo estilo para el enlace "Ver detalle" de la tabla y de las tarjetas.
const detailLinkClass =
  'inline-flex min-h-8 items-center gap-1 rounded-sm font-semibold whitespace-nowrap text-baq-green-700 underline-offset-4 outline-none hover:text-baq-green-600 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50';

// El logo lo sube cada colegio desde su vista; aquí solo se muestra. Es opcional para
// que la pantalla compile antes y después de que la API lo publique (HU-86).
type SchoolRow = TenantSummary & { logoUrl?: string | null };

const columns: DataTableColumn<SchoolRow>[] = [
  {
    key: 'name',
    header: 'Institución',
    icon: <School />,
    // El nombre también abre el detalle: en el celular la columna "Acciones"
    // queda fuera de la vista y hay que deslizar la tabla para verla.
    render: (tenant) => (
      <div className="flex items-center gap-3">
        <SchoolMark name={tenant.name} logoUrl={tenant.logoUrl} size="sm" />
        <div className="min-w-0">
          <Link
            to={`/superadmin/schools/${tenant.id}`}
            className="block font-semibold text-baq-blue-600 underline-offset-4 hover:underline"
          >
            {tenant.name}
          </Link>
          <span className="block text-sm text-text-muted">DANE {tenant.daneCode}</span>
        </div>
      </div>
    ),
  },
  {
    key: 'locality',
    header: 'Localidad',
    icon: <MapPin />,
    render: (tenant) => tenant.locality.name,
  },
  {
    key: 'status',
    header: 'Estado',
    icon: <CircleCheck />,
    render: (tenant) => <TenantStatusBadge status={tenant.status} />,
  },
  {
    key: 'createdAt',
    header: 'Registrada',
    icon: <CalendarDays />,
    render: (tenant) => (
      <span className="whitespace-nowrap">{formatTenantDate(tenant.createdAt)}</span>
    ),
  },
  {
    key: 'actions',
    header: 'Acciones',
    icon: <Settings />,
    render: (tenant) => (
      <Link
        to={`/superadmin/schools/${tenant.id}`}
        aria-label={`Ver ${tenant.name}`}
        className={detailLinkClass}
      >
        Ver detalle
      </Link>
    ),
  },
];

/** Una tarjeta por colegio: es la lista del celular y la vista "Tarjetas" del escritorio. */
function SchoolCards({ tenants }: { tenants: SchoolRow[] }) {
  return (
    <ListCardGrid label="Instituciones">
      {tenants.map((tenant) => (
        <ListCard key={tenant.id}>
          <div className="flex items-start justify-between gap-3">
            <SchoolMark name={tenant.name} logoUrl={tenant.logoUrl} />
            <TenantStatusBadge status={tenant.status} />
          </div>
          <div className="flex flex-col gap-1.5">
            <h3 className="font-brand text-lg leading-snug font-semibold wrap-anywhere text-baq-blue-600">
              {tenant.name}
            </h3>
            <ListCardRow icon={<IdCard />}>DANE {tenant.daneCode}</ListCardRow>
          </div>
          <ListCardDivider />
          <ListCardRow icon={<MapPin />}>{tenant.locality.name}</ListCardRow>
          <ListCardRow icon={<CalendarDays />}>
            Registrada {formatTenantDate(tenant.createdAt)}
          </ListCardRow>
          <Link
            to={`/superadmin/schools/${tenant.id}`}
            aria-label={`Ver ${tenant.name}`}
            className={`${detailLinkClass} self-start`}
          >
            Ver detalle
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        </ListCard>
      ))}
    </ListCardGrid>
  );
}

/** "9 colegios" o, con filtros, "3 resultados". */
function countLabel(total: number, filtered: boolean): string {
  if (filtered) return total === 1 ? '1 resultado' : `${total} resultados`;
  return total === 1 ? '1 institución' : `${total} instituciones`;
}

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
  const [newOpen, setNewOpen] = useState(false);
  // Arranca en tarjetas. La tabla solo cabe en pantallas anchas; en celular no se ofrece.
  const [view, setView] = useState<ListView>('cards');
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const showTable = isDesktop && view === 'table';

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
    setSearchParams((current) => updateListPage(current, page));
  }

  function changePageSize(pageSize: number) {
    setSearchParams((current) => updateListPageSize(current, pageSize));
  }

  const hasFilters = Boolean(params.search || params.status || params.localityId);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Instituciones"
        meta={<span>Registra y administra las instituciones del distrito.</span>}
        actions={
          <Button size="lg" onClick={() => setNewOpen(true)}>
            <Plus aria-hidden="true" />
            Registrar institución
          </Button>
        }
      />
      <div className="flex w-full flex-col gap-4">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
          <h2 className="font-brand text-xl font-semibold text-baq-blue-600">
            Lista de instituciones
          </h2>
          {tenants.data ? (
            <span className="text-sm text-text-muted">
              {countLabel(tenants.data.total, hasFilters)}
            </span>
          ) : null}
        </div>
        <div className="flex flex-col gap-3 md:flex-row">
          <Input
            type="search"
            aria-label="Buscar por nombre o código DANE"
            placeholder="Buscar por nombre o código DANE"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            className="md:max-w-sm"
          />
          <Select
            value={params.status ?? ''}
            onValueChange={(value) => changeFilter('status', value ?? '')}
          >
            <SelectTrigger aria-label="Estado" className="w-full md:w-48">
              <SelectValue>
                {params.status ? TENANT_STATUS_LABELS[params.status] : 'Todos los estados'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Todos los estados</SelectItem>
              {Object.values(TenantStatus).map((status) => (
                <SelectItem key={status} value={status}>
                  {TENANT_STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={params.localityId ? String(params.localityId) : ''}
            onValueChange={(value) => changeFilter('localityId', value ?? '')}
          >
            <SelectTrigger aria-label="Localidad" className="w-full md:w-56">
              <SelectValue>
                {params.localityId
                  ? (catalogs.data?.localities.find((l) => l.id === params.localityId)?.name ??
                    'Todas las localidades')
                  : 'Todas las localidades'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Todas las localidades</SelectItem>
              {catalogs.data?.localities.map((locality) => (
                <SelectItem key={locality.id} value={String(locality.id)}>
                  {locality.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isDesktop ? (
            <div className="md:ml-auto">
              <ListViewToggle value={view} onChange={setView} />
            </div>
          ) : null}
        </div>

        {tenants.isPending ? (
          <div className="flex flex-col gap-2" aria-label="Cargando instituciones">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : tenants.isError ? (
          <EmptyState
            title="No pudimos cargar las instituciones"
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
              title="Ninguna institución coincide"
              description="Prueba con otra búsqueda o quita algún filtro."
            />
          ) : (
            <EmptyState
              title="Aún no hay instituciones"
              description="Registra el primero para empezar."
              action={<Button onClick={() => setNewOpen(true)}>Registrar institución</Button>}
            />
          )
        ) : (
          <>
            {showTable ? (
              <DataTable
                columns={columns}
                rows={tenants.data.items}
                rowKey={(tenant) => tenant.id}
                minWidth={760}
              />
            ) : (
              <SchoolCards tenants={tenants.data.items} />
            )}
            <DataTablePagination
              page={tenants.data.page}
              totalPages={totalPages(tenants.data.total, tenants.data.pageSize)}
              pageSize={tenants.data.pageSize}
              total={tenants.data.total}
              onPageChange={changePage}
              onPageSizeChange={changePageSize}
            />
          </>
        )}
      </div>
      <NewSchoolDialog open={newOpen} onOpenChange={setNewOpen} />
    </div>
  );
}
