import type { SchoolComparisonRow } from '@nexoedu/shared';
import {
  ArrowDown,
  ArrowUp,
  CircleCheck,
  CircleMinus,
  GraduationCap,
  MapPin,
  Megaphone,
  School,
  Search,
  Users,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, DataTablePagination, type DataTableColumn } from '@/components/ui/data-table';
import { DEFAULT_PAGE_SIZE } from '@/components/ui/data-table.rules';
import { Input } from '@/components/ui/input';
import { ProgressBar } from '@/components/ui/progress-bar';
import { totalPages } from '@/features/tenants/tenants.rules';
import { useMediaQuery } from '@/lib/use-media-query';
import { schoolRatios, visibleSchools, type SchoolSortKey } from '../district.rules';
import { countText, ratioText } from '../indicators.rules';
import { DashboardSection } from './DashboardSection';
import { FilterSelect } from './DistrictFilters';

type Column = DataTableColumn<SchoolComparisonRow> & { key: SchoolSortKey };

function schoolLink(row: SchoolComparisonRow): ReactNode {
  return (
    <Link
      to={`/superadmin/schools/${row.tenantId}`}
      className="rounded-sm font-semibold text-baq-blue-600 underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {row.name}
    </Link>
  );
}

/** Conteo de estudiantes; el oculto va como etiqueta para que no parezca una cifra. */
function studentsCell(count: SchoolComparisonRow['studentsTotal']): ReactNode {
  return count === 'LT5' ? <Badge variant="gray">{countText(count)}</Badge> : countText(count);
}

const COLUMNS: Column[] = [
  {
    key: 'name',
    header: 'Institución',
    icon: <School />,
    sortable: true,
    // Los nombres largos parten en dos líneas para que quepan todas las cifras.
    render: (row) => <span className="block min-w-32 whitespace-normal">{schoolLink(row)}</span>,
  },
  {
    key: 'locality',
    header: 'Localidad',
    icon: <MapPin />,
    sortable: true,
    render: (row) => <span className="block whitespace-normal">{row.locality.name}</span>,
  },
  {
    key: 'students',
    header: 'Estudiantes',
    icon: <Users />,
    align: 'right',
    sortable: true,
    render: (row) => studentsCell(row.studentsTotal),
  },
  {
    key: 'updated',
    header: '% actualizados',
    icon: <CircleCheck />,
    align: 'right',
    sortable: true,
    render: (row) => {
      const ratio = schoolRatios(row).updated;
      return (
        <span className="inline-flex items-center justify-end gap-3">
          {ratio === null ? null : (
            <ProgressBar
              value={ratio * 100}
              label={`Actualizados de ${row.name}`}
              tone="blue"
              className="h-2 w-12"
            />
          )}
          <span className="min-w-10">{ratioText(ratio)}</span>
        </span>
      );
    },
  },
  {
    key: 'graduates',
    header: 'Graduados',
    icon: <GraduationCap />,
    align: 'right',
    sortable: true,
    render: (row) => ratioText(schoolRatios(row).graduates),
  },
  {
    key: 'neither',
    header: '% ni estudia ni trabaja',
    icon: <CircleMinus />,
    align: 'right',
    sortable: true,
    render: (row) => ratioText(schoolRatios(row).neither),
  },
];

const CAMPAIGN_COLUMN: Column = {
  key: 'campaign',
  header: 'Participación',
  icon: <Megaphone />,
  align: 'right',
  sortable: true,
  render: (row) => ratioText(schoolRatios(row).campaign),
};

// Junto al nombre: es lo que se busca al elegir una campaña, y al final quedaría
// escondida detrás del desplazamiento.
const CAMPAIGN_COLUMNS = [COLUMNS[0]!, CAMPAIGN_COLUMN, ...COLUMNS.slice(1)];

/** Comparación por colegio. La API manda todos: se busca, ordena y pagina aquí. */
export function SchoolsComparison({
  schools,
  campaigns,
  campaignId,
  onCampaignChange,
  withCampaign,
}: {
  schools: SchoolComparisonRow[];
  /** Campañas distritales que se pueden elegir. */
  campaigns: { id: string; title: string }[];
  /** Campaña elegida en el filtro. */
  campaignId: string | undefined;
  onCampaignChange: (campaignId: string) => void;
  /** Los datos traen una campaña: se agrega la columna de participación. */
  withCampaign: boolean;
}) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('-updated');
  const [page, setPage] = useState(1);
  const isWide = useMediaQuery('(min-width: 768px)');

  // Si se quita la campaña estando ordenada por ella, vuelve el orden de siempre.
  const activeSort = !withCampaign && sort.endsWith('campaign') ? '-updated' : sort;
  const rows = visibleSchools(schools, search, activeSort);
  const pages = totalPages(rows.length, DEFAULT_PAGE_SIZE);
  const current = Math.min(page, pages);
  const start = (current - 1) * DEFAULT_PAGE_SIZE;
  const visible = rows.slice(start, start + DEFAULT_PAGE_SIZE);
  const columns = withCampaign ? CAMPAIGN_COLUMNS : COLUMNS;
  const emptyMessage = search
    ? 'Ninguna institución con ese nombre.'
    : 'No hay instituciones con datos.';

  function changeSort(next: string) {
    setSort(next);
    setPage(1);
  }

  return (
    <DashboardSection
      title="Comparación por institución"
      icon={School}
      action={
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <FilterSelect
            label="Campaña distrital"
            all="Todas las campañas"
            value={campaignId ?? ''}
            options={campaigns.map(({ id, title }) => ({ value: id, label: title }))}
            onChange={onCampaignChange}
          />
          <div className="relative w-full sm:w-65">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Buscar institución"
              placeholder="Buscar institución"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              className="h-11 pl-10"
            />
          </div>
        </div>
      }
    >
      {isWide ? (
        <DataTable
          columns={columns}
          rows={visible}
          rowKey={(row) => row.tenantId}
          emptyMessage={emptyMessage}
          sort={activeSort}
          onSortChange={(next) => changeSort(next ?? '-updated')}
          minWidth={820}
          compact
        />
      ) : (
        <SchoolsList
          columns={columns}
          rows={visible}
          sort={activeSort}
          onSortChange={changeSort}
          emptyMessage={emptyMessage}
        />
      )}
      <DataTablePagination
        page={current}
        totalPages={pages}
        summary={
          rows.length === 0
            ? '0 resultados'
            : `Mostrando ${start + 1}–${start + visible.length} de ${countText(rows.length)} · Página ${current} de ${pages}`
        }
        onPageChange={setPage}
      />
    </DashboardSection>
  );
}

/** En el celular no hay tabla: cada colegio es un bloque y se ordena con una lista. */
function SchoolsList({
  columns,
  rows,
  sort,
  onSortChange,
  emptyMessage,
}: {
  columns: Column[];
  rows: SchoolComparisonRow[];
  sort: string;
  onSortChange: (sort: string) => void;
  emptyMessage: string;
}) {
  const descending = sort.startsWith('-');
  const key = descending ? sort.slice(1) : sort;
  const Arrow = descending ? ArrowDown : ArrowUp;
  return (
    <>
      <div className="flex gap-2">
        <FilterSelect
          label="Ordenar por"
          all="% actualizados"
          value={key === 'updated' ? '' : key}
          options={columns
            .filter((column) => column.key !== 'updated')
            .map(({ key: value, header }) => ({ value, label: header }))}
          onChange={(value) => onSortChange(`${descending ? '-' : ''}${value || 'updated'}`)}
        />
        <Button
          variant="outline"
          size="lg"
          className="w-11 shrink-0 px-0"
          aria-label={descending ? 'Orden de mayor a menor' : 'Orden de menor a mayor'}
          onClick={() => onSortChange(descending ? key : `-${key}`)}
        >
          <Arrow aria-hidden="true" />
        </Button>
      </div>
      {rows.length === 0 ? (
        <p className="text-text-secondary">{emptyMessage}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border-subtle">
          {rows.map((row) => {
            const ratios = schoolRatios(row);
            const facts = [
              { label: 'Estudiantes', value: studentsCell(row.studentsTotal) },
              { label: 'Actualizados', value: ratioText(ratios.updated) },
              { label: 'Graduados', value: ratioText(ratios.graduates) },
              { label: 'Ni estudia ni trabaja', value: ratioText(ratios.neither) },
              ...(columns.some((column) => column.key === 'campaign')
                ? [{ label: 'Participación', value: ratioText(ratios.campaign) }]
                : []),
            ];
            return (
              <li key={row.tenantId} className="flex flex-col gap-2 py-3.5">
                <div>
                  {schoolLink(row)}
                  <p className="text-[13px] text-text-secondary">{row.locality.name}</p>
                </div>
                <ProgressBar
                  value={(ratios.updated ?? 0) * 100}
                  label={`Actualizados de ${row.name}`}
                  tone="blue"
                  className="h-2"
                />
                <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                  {facts.map(({ label, value }) => (
                    <div key={label} className="flex flex-col-reverse">
                      <dt className="text-xs text-text-muted">{label}</dt>
                      <dd className="font-semibold tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
