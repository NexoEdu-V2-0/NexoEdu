import { describe, expect, it } from 'vitest';
import { readCsv } from './csv.reader';

describe('readCsv', () => {
  it('lee encabezados y filas con el número de fila del archivo', () => {
    const result = readCsv(Buffer.from('a,b\n1,2\n3,4\n'));
    expect(result.headers).toEqual(['a', 'b']);
    expect(result.rows).toEqual([
      { rowNumber: 2, values: { a: '1', b: '2' } },
      { rowNumber: 3, values: { a: '3', b: '4' } },
    ]);
  });

  it('acepta BOM de UTF-8 y conserva las tildes', () => {
    const buffer = Buffer.concat([
      Buffer.from([0xef, 0xbb, 0xbf]),
      Buffer.from('nombres\nAna María\n'),
    ]);
    const result = readCsv(buffer);
    expect(result.headers).toEqual(['nombres']);
    expect(result.rows[0].values.nombres).toBe('Ana María');
  });

  it('acepta punto y coma como separador', () => {
    const result = readCsv(Buffer.from('a;b\r\n1;2\r\n'));
    expect(result.headers).toEqual(['a', 'b']);
    expect(result.rows[0].values).toEqual({ a: '1', b: '2' });
  });

  it('recorta espacios y respeta comas dentro de comillas', () => {
    const result = readCsv(Buffer.from('a,b\n"  x, y ", z \n'));
    expect(result.rows[0].values).toEqual({ a: 'x, y', b: 'z' });
  });

  it('salta filas vacías sin perder la numeración', () => {
    const result = readCsv(Buffer.from('a,b\n1,2\n\n,\n5,6\n'));
    expect(result.rows.map((row) => row.rowNumber)).toEqual([2, 5]);
  });

  it('deja vacías las celdas que faltan en una fila corta', () => {
    const result = readCsv(Buffer.from('a,b,c\n1\n'));
    expect(result.rows[0].values).toEqual({ a: '1', b: '', c: '' });
  });

  it('devuelve vacío si el archivo no tiene contenido', () => {
    expect(readCsv(Buffer.alloc(0))).toEqual({ headers: [], rows: [] });
  });

  it('solo encabezados: sin filas', () => {
    expect(readCsv(Buffer.from('a,b\n')).rows).toEqual([]);
  });
});
