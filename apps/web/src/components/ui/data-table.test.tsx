import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  DataTable,
  DataTablePagination,
  type DataTableColumn,
  type DataTableProps,
} from './data-table';

type DemoRow = { id: string; name: string };

const columns: DataTableColumn<DemoRow>[] = [
  { key: 'id', header: 'Id', render: (row) => row.id },
  { key: 'name', header: 'Nombre', render: (row) => row.name },
];
const rows: DemoRow[] = [{ id: '1', name: 'Uno' }];

function renderTable(props?: Partial<DataTableProps<DemoRow>>) {
  return render(
    <DataTable<DemoRow> columns={columns} rows={rows} rowKey={(row) => row.id} {...props} />,
  );
}

/**
 * El mínimo global de 320 px evita que la tabla se aprette en el celular:
 * se desplaza de lado dentro de su contenedor en vez de encogerse.
 */
describe('DataTable mínimo global', () => {
  it('aplica minWidth 320 por defecto al <table>', () => {
    const { container } = renderTable();
    const table = container.querySelector('table')!;
    expect(table.style.minWidth).toBe('320px');
  });

  it('respeta un minWidth explícito cuando se pasa', () => {
    const { container } = renderTable({ minWidth: 700 });
    const table = container.querySelector('table')!;
    expect(table.style.minWidth).toBe('700px');
  });

  it('siempre lleva style minWidth, nunca vacío', () => {
    const { container } = renderTable();
    const table = container.querySelector('table')!;
    expect(table.style.minWidth).not.toBe('');
  });
});

describe('DataTablePagination', () => {
  afterEach(cleanup);

  it('salta directo a otra página y marca la actual', () => {
    const onPageChange = vi.fn();
    render(<DataTablePagination page={1} totalPages={4} total={65} onPageChange={onPageChange} />);
    expect(screen.getByText('65 resultados')).toBeDefined();
    expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('1');
    expect(screen.getByRole('button', { name: 'Página anterior' })).toHaveProperty(
      'disabled',
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Página 3' }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it('cambia cuántos se ven por página', async () => {
    const onPageSizeChange = vi.fn();
    render(
      <DataTablePagination
        page={1}
        totalPages={4}
        total={65}
        pageSize={20}
        onPageChange={vi.fn()}
        onPageSizeChange={onPageSizeChange}
      />,
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Cantidad por página' }));
    const option = await screen.findByRole('option', { name: '50' });
    // El Select solo acepta el clic si el puntero empezó sobre la opción.
    fireEvent.pointerDown(option);
    fireEvent.click(option);
    expect(onPageSizeChange).toHaveBeenCalledWith(50);
  });

  it('con una sola página y pocos elementos solo dice el total', () => {
    render(
      <DataTablePagination
        page={1}
        totalPages={1}
        total={1}
        pageSize={20}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
      />,
    );
    expect(screen.getByText('1 resultado')).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});
