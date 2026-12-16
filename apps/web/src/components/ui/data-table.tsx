import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { nextSort, paginationLabel, type DataTableSort } from './data-table.rules';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';

/** Definición de una columna de la tabla. */
export interface DataTableColumn<T> {
  /** Clave única de la columna. También es el campo de orden si es ordenable. */
  key: string;
  /** Texto del encabezado. */
  header: string;
  /** Renderiza el contenido de la celda. */
  render: (row: T) => ReactNode;
  /** Si el encabezado es un botón para ordenar por esta columna. */
  sortable?: boolean;
}

export type { DataTableSort } from './data-table.rules';

/** Propiedades de la tabla de datos. */
export interface DataTableProps<T> {
  /** Columnas a mostrar. */
  columns: DataTableColumn<T>[];
  /** Filas de datos. */
  rows: T[];
  /** Obtiene una clave estable por fila. */
  rowKey: (row: T) => string;
  /** Mensaje cuando no hay filas. */
  emptyMessage?: string;
  /** Orden actual (solo si hay columnas ordenables). */
  sort?: DataTableSort;
  /** Se llama con el orden nuevo al pulsar un encabezado ordenable. */
  onSortChange?: (sort: DataTableSort) => void;
  /** Ancho mínimo de la tabla en px: en el celular se desplaza de lado en vez de apretarse. */
  minWidth?: number;
}

/**
 * Tabla de datos armada sobre las piezas de `table` de shadcn/ui.
 * Las listas del sistema (colegios, estudiantes, cargas) solo pasan columnas y
 * filas; la paginación vive aparte porque la hace el servidor.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  emptyMessage = 'No hay datos para mostrar.',
  sort,
  onSortChange,
  minWidth,
}: DataTableProps<T>) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <Table style={minWidth ? { minWidth } : undefined}>
        <TableHeader className="bg-baq-blue-50">
          <TableRow className="hover:bg-transparent">
            {columns.map((column) => (
              <TableHead
                key={column.key}
                className="h-auto px-3.5 py-3 text-[15px] font-semibold text-baq-blue-600"
                aria-sort={ariaSort(sort, column)}
              >
                {column.sortable && onSortChange ? (
                  <SortButton
                    column={column}
                    sort={sort}
                    onClick={() => onSortChange(nextSort(sort, column.key))}
                  />
                ) : (
                  column.header
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell className="px-3.5 py-6 text-text-secondary" colSpan={columns.length}>
                {emptyMessage}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow key={rowKey(row)}>
                {columns.map((column) => (
                  <TableCell key={column.key} className="px-3.5 py-3 align-top text-[15px]">
                    {column.render(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

/** Encabezado ordenable: el ícono dice si la columna manda el orden y en qué sentido. */
function SortButton<T>({
  column,
  sort,
  onClick,
}: {
  column: DataTableColumn<T>;
  sort: DataTableSort;
  onClick: () => void;
}) {
  const active = sort === column.key || sort === `-${column.key}`;
  const Icon = !active ? ArrowUpDown : sort === column.key ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Ordenar por ${column.header.toLowerCase()}`}
      className="inline-flex min-h-6 items-center gap-1.5 rounded-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {column.header}
      <Icon
        aria-hidden="true"
        className={cn('size-4', active ? 'text-baq-blue-600' : 'text-text-muted')}
      />
    </button>
  );
}

function ariaSort<T>(
  sort: DataTableSort,
  column: DataTableColumn<T>,
): 'ascending' | 'descending' | undefined {
  if (!column.sortable) return undefined;
  if (sort === column.key) return 'ascending';
  if (sort === `-${column.key}`) return 'descending';
  return undefined;
}

/** Propiedades del paginador de tabla. */
export interface DataTablePaginationProps {
  /** Página actual (empieza en 1). */
  page: number;
  /** Total de páginas. */
  totalPages: number;
  /** Cambia la página. */
  onPageChange: (page: number) => void;
  /**
   * Si se pasan, el texto dice qué filas se ven: "Mostrando 1–10 de 118 · Página 1 de 12".
   * Sin ellos solo dice la página.
   */
  pageSize?: number;
  /** Total de filas en todas las páginas (va junto con `pageSize`). */
  total?: number;
  /** Texto propio para el resumen (por ejemplo "4 errores"); reemplaza al "Mostrando…". */
  summary?: string;
}

/** Botones de página anterior y siguiente para una lista paginada. */
export function DataTablePagination(props: DataTablePaginationProps) {
  const { page, totalPages, onPageChange } = props;
  return (
    <div className="flex flex-col gap-3 text-[15px] sm:flex-row sm:items-center sm:justify-between">
      <span className="text-text-secondary">{paginationLabel(props)}</span>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => onPageChange(page - 1)} disabled={page <= 1}>
          Anterior
        </Button>
        <Button
          variant="outline"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
        >
          Siguiente
        </Button>
      </div>
    </div>
  );
}
