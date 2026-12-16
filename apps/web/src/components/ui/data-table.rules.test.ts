import { describe, expect, it } from 'vitest';
import { nextSort, paginationLabel } from './data-table.rules';

describe('nextSort', () => {
  it('ordena ascendente al pulsar una columna nueva', () => {
    expect(nextSort(undefined, 'fileName')).toBe('fileName');
    expect(nextSort('-createdAt', 'fileName')).toBe('fileName');
  });

  it('alterna entre ascendente y descendente en la misma columna', () => {
    expect(nextSort('fileName', 'fileName')).toBe('-fileName');
    expect(nextSort('-fileName', 'fileName')).toBe('fileName');
  });
});

describe('paginationLabel', () => {
  it('sin total solo dice la página', () => {
    expect(paginationLabel({ page: 1, totalPages: 3 })).toBe('Página 1 de 3');
  });

  it('con total dice qué filas se ven, sin pasarse del total en la última página', () => {
    expect(paginationLabel({ page: 1, totalPages: 12, pageSize: 10, total: 118 })).toBe(
      'Mostrando 1–10 de 118 · Página 1 de 12',
    );
    expect(paginationLabel({ page: 12, totalPages: 12, pageSize: 10, total: 118 })).toBe(
      'Mostrando 111–118 de 118 · Página 12 de 12',
    );
  });

  it('un resumen propio reemplaza al "Mostrando…"', () => {
    expect(paginationLabel({ page: 1, totalPages: 1, summary: '4 errores' })).toBe(
      'Página 1 de 1 · 4 errores',
    );
  });
});
