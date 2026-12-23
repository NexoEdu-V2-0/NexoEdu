import type { SchoolComparisonRow } from '@nexoedu/shared';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { DataTable, DataTablePagination, type DataTableColumn } from '@/components/ui/data-table';
import { DEFAULT_PAGE_SIZE } from '@/components/ui/data-table.rules';
import { Input } from '@/components/ui/input';
import { SectionCard } from '@/components/ui/section-card';
import { totalPages } from '@/features/tenants/tenants.rules';
import { schoolRatios, visibleSchools, type SchoolSortKey } from '../district.rules';
import { countText, ratioText } from '../indicators.rules';

type Column = DataTableColumn<SchoolComparisonRow> & { key: SchoolSortKey };

const COLUMNS: Column[] = [
  {
    key: 'name',
    header: 'Colegio',
    sortable: true,
    render: (row) => (
      <Link
        to={`/superadmin/schools/${row.tenantId}`}
        className="rounded-sm font-semibold text-baq-blue-600 underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {row.name}
      </Link>
    ),
  },
  {
    key: 'locality',
    header: 'Localidad',
    sortable: true,
    render: (row) => row.locality.name,
  },
  {
    key: 'students',
    header: 'Estudiantes',
    sortable: true,
    render: (row) => countText(row.studentsTotal),
  },
  {
    key: 'updated',
    header: '% actualizados',
    sortable: true,
    render: (row) => ratioText(schoolRatios(row).updated),
  },
  {
    key: 'graduates',
    header: 'Graduados',
    sortable: true,
    render: (row) => ratioText(schoolRatios(row).graduates),
  },
  {
    key: 'neither',
    header: '% ni estudia ni trabaja',
    sortable: true,
    render: (row) => ratioText(schoolRatios(row).neither),
  },
];

const CAMPAIGN_COLUMN: Column = {
  key: 'campaign',
  header: 'Participación',
  sortable: true,
  render: (row) => ratioText(schoolRatios(row).campaign),
};

// Junto al nombre: es lo que se busca al elegir una campaña, y al final quedaría
// escondida detrás del desplazamiento.
const CAMPAIGN_COLUMNS = [COLUMNS[0]!, CAMPAIGN_COLUMN, ...COLUMNS.slice(1)];

/** Comparación por colegio. La API manda todos: se busca, ordena y pagina aquí. */
export function SchoolsComparison({
  schools,
  withCampaign,
}: {
  schools: SchoolComparisonRow[];
  /** Agrega la columna de participación en la campaña elegida. */
  withCampaign: boolean;
}) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('-updated');
  const [page, setPage] = useState(1);

  // Si se quita la campaña estando ordenada por ella, vuelve el orden de siempre.
  const activeSort = !withCampaign && sort.endsWith('campaign') ? '-updated' : sort;
  const rows = visibleSchools(schools, search, activeSort);
  const pages = totalPages(rows.length, DEFAULT_PAGE_SIZE);
  const current = Math.min(page, pages);

  return (
    <SectionCard
      title="Comparación por colegio"
      action={
        <div className="relative w-full sm:w-65">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Buscar colegio"
            placeholder="Buscar colegio"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            className="pl-10"
          />
        </div>
      }
    >
      <DataTable
        columns={withCampaign ? CAMPAIGN_COLUMNS : COLUMNS}
        rows={rows.slice((current - 1) * DEFAULT_PAGE_SIZE, current * DEFAULT_PAGE_SIZE)}
        rowKey={(row) => row.tenantId}
        emptyMessage={search ? 'Ningún colegio con ese nombre.' : 'No hay colegios con datos.'}
        sort={activeSort}
        onSortChange={(next) => {
          setSort(next ?? '-updated');
          setPage(1);
        }}
        minWidth={820}
      />
      <DataTablePagination
        page={current}
        totalPages={pages}
        total={rows.length}
        onPageChange={setPage}
      />
    </SectionCard>
  );
}
