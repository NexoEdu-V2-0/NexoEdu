import type { ReactNode } from 'react';
import { Button } from './button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';

/** Definición de una columna de la tabla. */
export interface DataTableColumn<T> {
  /** Clave única de la columna. */
  key: string;
  /** Texto del encabezado. */
  header: string;
  /** Renderiza el contenido de la celda. */
  render: (row: T) => ReactNode;
}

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
}

/**
 * Tabla de datos armada sobre las piezas de `table` de shadcn/ui.
 * Las listas del sistema (colegios, estudiantes) solo pasan columnas y filas;
 * la paginación vive aparte porque la hace el servidor.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  emptyMessage = 'No hay datos para mostrar.',
}: DataTableProps<T>) {
  return (
    <div className="rounded-xl border border-border bg-card">
      <Table>
        <TableHeader className="bg-baq-blue-50">
          <TableRow>
            {columns.map((column) => (
              <TableHead key={column.key} className="font-semibold text-baq-blue-600">
                {column.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell className="py-6 text-text-secondary" colSpan={columns.length}>
                {emptyMessage}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow key={rowKey(row)}>
                {columns.map((column) => (
                  <TableCell key={column.key}>{column.render(row)}</TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

/** Propiedades del paginador de tabla. */
export interface DataTablePaginationProps {
  /** Página actual (empieza en 1). */
  page: number;
  /** Total de páginas. */
  totalPages: number;
  /** Cambia la página. */
  onPageChange: (page: number) => void;
}

/** Botones de página anterior y siguiente para una lista paginada en el servidor. */
export function DataTablePagination({ page, totalPages, onPageChange }: DataTablePaginationProps) {
  return (
    <div className="flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <span className="text-text-secondary">
        Página {page} de {totalPages}
      </span>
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
