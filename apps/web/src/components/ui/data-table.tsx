import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { nextSort, PAGE_SIZES, pageItems, type DataTableSort } from './data-table.rules';
import {
  Pagination,
  PaginationButton,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from './pagination';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';

/** Definición de una columna de la tabla. */
export interface DataTableColumn<T> {
  /** Clave única de la columna. También es el campo de orden si es ordenable. */
  key: string;
  /** Texto del encabezado. */
  header: string;
  /** Reemplaza el texto del encabezado (por ejemplo, la casilla de "seleccionar todos"). */
  headerContent?: ReactNode;
  /** Icono pequeño antes del texto del encabezado (decorativo). */
  icon?: ReactNode;
  /** Renderiza el contenido de la celda. */
  render: (row: T) => ReactNode;
  /** Si el encabezado es un botón para ordenar por esta columna. */
  sortable?: boolean;
  /** Las cifras van a la derecha para compararlas de un vistazo. */
  align?: 'right';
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
  /**
   * Título del grupo de una fila. Cada vez que cambia entre filas seguidas sale
   * una fila de título (por ejemplo "Egresados"). Sin título, no sale.
   */
  groupLabel?: (row: T) => string | undefined;
  /** Mensaje cuando no hay filas. */
  emptyMessage?: string;
  /** Orden actual (solo si hay columnas ordenables). */
  sort?: DataTableSort;
  /** Se llama con el orden nuevo al pulsar un encabezado ordenable. */
  onSortChange?: (sort: DataTableSort) => void;
  /** Ancho mínimo de la tabla en px. Por defecto 320: en el celular se desplaza
   * de lado en vez de apretarse, y nunca se aplica un ancho menor que el mínimo global.
   */
  minWidth?: number;
  /** Celdas más juntas, para tablas con muchas columnas. */
  compact?: boolean;
}

/** Texto del encabezado, con su icono delante si la columna lo trae. */
function HeaderLabel<T>({ column }: { column: DataTableColumn<T> }) {
  if (!column.icon) return column.header;
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className="inline-flex text-text-muted [&_svg]:size-4">
        {column.icon}
      </span>
      {column.header}
    </span>
  );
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
  groupLabel,
  emptyMessage = 'No hay datos para mostrar.',
  sort,
  onSortChange,
  minWidth = 320,
  compact,
}: DataTableProps<T>) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <Table style={{ minWidth }}>
        <TableHeader className="bg-baq-blue-50">
          <TableRow className="hover:bg-transparent">
            {columns.map((column) => (
              <TableHead
                key={column.key}
                className={cn(
                  'h-auto px-3.5 py-3 text-[15px] font-semibold text-baq-blue-600',
                  // El título de una cifra puede partirse en dos líneas para no ensanchar la tabla.
                  column.align === 'right' && 'text-right whitespace-normal',
                  compact && 'px-2.5',
                )}
                aria-sort={ariaSort(sort, column)}
              >
                {column.sortable && onSortChange ? (
                  <SortButton
                    column={column}
                    sort={sort}
                    onClick={() => onSortChange(nextSort(sort, column.key))}
                  />
                ) : (
                  (column.headerContent ?? <HeaderLabel column={column} />)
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
            rows.map((row, index) => {
              const group = groupLabel?.(row);
              const previous = index > 0 ? groupLabel?.(rows[index - 1]!) : undefined;
              return (
                <Fragment key={rowKey(row)}>
                  {group && group !== previous ? (
                    <TableRow className="bg-bg-subtle hover:bg-bg-subtle">
                      <th
                        colSpan={columns.length}
                        scope="colgroup"
                        className="px-3.5 py-2.5 text-left font-brand text-[13px] font-bold tracking-wider text-text-secondary uppercase"
                      >
                        {group}
                      </th>
                    </TableRow>
                  ) : null}
                  <TableRow>
                    {columns.map((column) => (
                      <TableCell
                        key={column.key}
                        className={cn(
                          'px-3.5 py-3 align-top text-[15px]',
                          column.align === 'right' && 'text-right tabular-nums',
                          compact && 'px-2.5',
                        )}
                      >
                        {column.render(row)}
                      </TableCell>
                    ))}
                  </TableRow>
                </Fragment>
              );
            })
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
      className={cn(
        'inline-flex min-h-6 items-center gap-1.5 rounded-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        // Sin un mínimo, un título largo se parte palabra por palabra.
        column.align === 'right' && column.header.length > 16 && 'min-w-36 text-right',
      )}
    >
      <HeaderLabel column={column} />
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

/** Propiedades del paginador de listas. */
export interface DataTablePaginationProps {
  /** Página actual (empieza en 1). */
  page: number;
  /** Total de páginas. */
  totalPages: number;
  /** Cambia la página. */
  onPageChange: (page: number) => void;
  /** Total de elementos en todas las páginas; se muestra como "118 resultados". */
  total?: number;
  /** Texto propio que reemplaza al total (por ejemplo "4 errores"). */
  summary?: string;
  /** Elementos por página (va junto con `onPageSizeChange`). */
  pageSize?: number;
  /** Cambia cuántos se ven. Sin esta función no sale el selector. */
  onPageSizeChange?: (pageSize: number) => void;
}

/**
 * Paginador de tablas y tarjetas: total, cuántos ver por página y botones para
 * ir a la anterior, a la siguiente o directo a una página.
 */
export function DataTablePagination({
  page,
  totalPages,
  onPageChange,
  total,
  summary,
  pageSize,
  onPageSizeChange,
}: DataTablePaginationProps) {
  // La URL puede pedir una página que ya no existe; así siempre se puede volver.
  const current = Math.min(page, totalPages);
  const text = summary ?? (total === undefined ? undefined : pluralizeResults(total));
  // Con pocos elementos, cualquier tamaño muestra lo mismo.
  const showSizes =
    onPageSizeChange !== undefined &&
    pageSize !== undefined &&
    (total === undefined || total > PAGE_SIZES[0]);

  return (
    <div className="flex flex-col gap-3 text-[15px] md:flex-row md:items-center md:justify-between">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-text-secondary">
        {text ? <span>{text}</span> : null}
        {showSizes ? (
          <div className="flex items-center gap-2">
            <span aria-hidden="true">Por página</span>
            <Select
              value={String(pageSize)}
              onValueChange={(value) => onPageSizeChange(Number(value))}
            >
              <SelectTrigger aria-label="Cantidad por página" className="w-20">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZES.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </div>
      {totalPages > 1 ? (
        <Pagination>
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                disabled={current <= 1}
                onClick={() => onPageChange(current - 1)}
              />
            </PaginationItem>
            {pageItems(current, totalPages).map((item) => (
              <PaginationItem key={item}>
                {typeof item === 'number' ? (
                  <PaginationButton
                    aria-label={`Página ${item}`}
                    isActive={item === page}
                    onClick={() => onPageChange(item)}
                  >
                    {item}
                  </PaginationButton>
                ) : (
                  <PaginationEllipsis />
                )}
              </PaginationItem>
            ))}
            <PaginationItem>
              <PaginationNext
                disabled={current >= totalPages}
                onClick={() => onPageChange(current + 1)}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      ) : null}
    </div>
  );
}

function pluralizeResults(total: number): string {
  const count = new Intl.NumberFormat('es-CO').format(total);
  return total === 1 ? '1 resultado' : `${count} resultados`;
}
