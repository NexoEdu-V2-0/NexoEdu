import type { ReactNode } from 'react';
import { Button } from './Button';

/** Definición de una columna de la tabla. */
export interface TableColumn<T> {
  /** Clave única de la columna. */
  key: string;
  /** Texto del encabezado. */
  header: string;
  /** Renderiza el contenido de la celda. */
  render: (row: T) => ReactNode;
}

/** Propiedades de la tabla. */
export interface TableProps<T> {
  /** Columnas a mostrar. */
  columns: TableColumn<T>[];
  /** Filas de datos. */
  rows: T[];
  /** Obtiene una clave estable por fila. */
  rowKey: (row: T) => string;
  /** Mensaje cuando no hay filas. */
  emptyMessage?: string;
}

/**
 * Tabla base con estilos institucionales.
 * Muestra un mensaje cuando no hay datos.
 */
export function Table<T>({
  columns,
  rows,
  rowKey,
  emptyMessage = 'No hay datos para mostrar.',
}: TableProps<T>) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border-subtle bg-white">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-baq-blue-50 text-baq-blue-600">
          <tr>
            {columns.map((column) => (
              <th key={column.key} className="px-4 py-3 font-semibold">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td className="px-4 py-6 text-text-secondary" colSpan={columns.length}>
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)} className="border-t border-border-subtle">
                {columns.map((column) => (
                  <td key={column.key} className="px-4 py-3 text-text-primary">
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

/** Propiedades del paginador de tabla. */
export interface TablePaginationProps {
  /** Página actual (1-based). */
  page: number;
  /** Total de páginas. */
  totalPages: number;
  /** Cambia la página. */
  onPageChange: (page: number) => void;
}

/**
 * Controles de paginación para la tabla.
 */
export function TablePagination({ page, totalPages, onPageChange }: TablePaginationProps) {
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
