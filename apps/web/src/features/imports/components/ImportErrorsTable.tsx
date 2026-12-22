import type { ImportRowError } from '@nexoedu/shared';
import { useState } from 'react';
import { DataTable, DataTablePagination, type DataTableColumn } from '@/components/ui/data-table';
import { DEFAULT_PAGE_SIZE } from '@/components/ui/data-table.rules';
import { totalPages } from '@/features/tenants/tenants.rules';
import { pluralize } from '../imports.rules';

type NumberedError = ImportRowError & { key: string };

const columns: DataTableColumn<NumberedError>[] = [
  { key: 'rowNumber', header: 'Fila', render: (error) => error.rowNumber },
  { key: 'column', header: 'Columna', render: (error) => error.column ?? 'Toda la fila' },
  { key: 'message', header: 'Mensaje', render: (error) => error.message },
];

/**
 * Errores por fila del archivo: tabla en escritorio y lista en el celular,
 * con paginación en el navegador.
 *
 * @param errors Errores del lote, ya ordenados por fila.
 */
export function ImportErrorsTable({ errors }: { errors: ImportRowError[] }) {
  // Los errores llegan completos en el detalle del lote, así que se paginan aquí.
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const rows: NumberedError[] = errors
    .slice((page - 1) * pageSize, page * pageSize)
    .map((error, index) => ({ ...error, key: `${page}-${index}` }));

  return (
    <div className="flex flex-col gap-3">
      <div className="hidden sm:block">
        <DataTable columns={columns} rows={rows} rowKey={(error) => error.key} />
      </div>
      <ul aria-label="Errores del archivo" className="flex flex-col gap-2.5 sm:hidden">
        {rows.map((error) => (
          <li
            key={error.key}
            className="flex flex-col gap-1 rounded-xl border border-border-subtle bg-white px-3.5 py-3"
          >
            <p className="flex flex-wrap gap-x-2 font-semibold">
              <span>Fila {error.rowNumber}</span>
              <span className="font-normal wrap-anywhere text-text-secondary">
                {error.column ?? 'Toda la fila'}
              </span>
            </p>
            <p className="leading-normal">{error.message}</p>
          </li>
        ))}
      </ul>
      <DataTablePagination
        page={page}
        totalPages={totalPages(errors.length, pageSize)}
        total={errors.length}
        pageSize={pageSize}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        onPageChange={setPage}
        summary={pluralize(errors.length, 'error', 'errores')}
      />
    </div>
  );
}
