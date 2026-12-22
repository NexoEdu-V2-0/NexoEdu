import { describe, expect, it } from 'vitest';
import { nextSort, pageItems, parsePageSize } from './data-table.rules';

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

describe('pageItems', () => {
  it('con pocas páginas las muestra todas', () => {
    expect(pageItems(1, 1)).toEqual([1]);
    expect(pageItems(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('con muchas deja la primera, la última y las cercanas', () => {
    expect(pageItems(1, 12)).toEqual([1, 2, 3, 4, 5, 'gap-end', 12]);
    expect(pageItems(6, 12)).toEqual([1, 'gap-start', 5, 6, 7, 'gap-end', 12]);
    expect(pageItems(10, 12)).toEqual([1, 'gap-start', 8, 9, 10, 11, 12]);
  });
});

describe('parsePageSize', () => {
  it('solo acepta las cantidades del selector', () => {
    expect(parsePageSize(new URLSearchParams('pageSize=50'))).toBe(50);
    expect(parsePageSize(new URLSearchParams('pageSize=5000'))).toBe(20);
    expect(parsePageSize(new URLSearchParams())).toBe(20);
  });
});
