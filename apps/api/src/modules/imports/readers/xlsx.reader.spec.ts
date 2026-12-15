import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { readXlsx } from './xlsx.reader';

/** Arma un .xlsx en memoria con las filas dadas (la primera es el encabezado). */
async function buildXlsx(rows: ExcelJS.CellValue[][]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Estudiantes');
  rows.forEach((row, index) => {
    row.forEach((value, column) => {
      sheet.getCell(index + 1, column + 1).value = value;
    });
  });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

describe('readXlsx', () => {
  it('lee encabezados y filas con el número de fila del archivo', async () => {
    const buffer = await buildXlsx([
      ['a', 'b'],
      ['x', 'y'],
      ['z', 'w'],
    ]);
    const result = await readXlsx(buffer);
    expect(result.headers).toEqual(['a', 'b']);
    expect(result.rows).toEqual([
      { rowNumber: 2, values: { a: 'x', b: 'y' } },
      { rowNumber: 3, values: { a: 'z', b: 'w' } },
    ]);
  });

  it('convierte fechas a YYYY-MM-DD y números sin .0', async () => {
    const buffer = await buildXlsx([
      ['fecha', 'grado', 'decimal'],
      [new Date(Date.UTC(2010, 4, 3)), 11, 11.0],
    ]);
    const result = await readXlsx(buffer);
    expect(result.rows[0].values).toEqual({ fecha: '2010-05-03', grado: '11', decimal: '11' });
  });

  it('recorta espacios y lee texto enriquecido y fórmulas como texto', async () => {
    const buffer = await buildXlsx([
      ['a', 'b', 'c'],
      [
        '  hola ',
        { richText: [{ text: 'rico ' }, { text: 'texto' }] },
        { formula: '1+1', result: 2 },
      ],
    ]);
    const result = await readXlsx(buffer);
    expect(result.rows[0].values).toEqual({ a: 'hola', b: 'rico texto', c: '2' });
  });

  it('salta filas vacías sin perder la numeración', async () => {
    const buffer = await buildXlsx([['a'], ['1'], [null], ['3'], ['  ']]);
    const result = await readXlsx(buffer);
    expect(result.rows.map((row) => row.rowNumber)).toEqual([2, 4]);
  });

  it('deja vacía una celda sin valor', async () => {
    const buffer = await buildXlsx([
      ['a', 'b', 'c'],
      ['1', null, '3'],
    ]);
    const result = await readXlsx(buffer);
    expect(result.rows[0].values).toEqual({ a: '1', b: '', c: '3' });
  });

  it('lee solo la primera hoja', async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('Primera').getCell(1, 1).value = 'uno';
    workbook.addWorksheet('Segunda').getCell(1, 1).value = 'dos';
    const result = await readXlsx(Buffer.from(await workbook.xlsx.writeBuffer()));
    expect(result.headers).toEqual(['uno']);
  });

  it('falla con un archivo que no es Excel', async () => {
    await expect(readXlsx(Buffer.from('esto es texto'))).rejects.toThrow();
  });
});
