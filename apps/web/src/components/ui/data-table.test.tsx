import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { DataTable, type DataTableColumn, type DataTableProps } from './data-table';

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
