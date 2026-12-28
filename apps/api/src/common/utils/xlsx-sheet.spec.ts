import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { buildXlsxSheet } from './xlsx-sheet';

/** Vuelve a abrir el archivo como lo haría Excel. */
async function open(buffer: Buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  return workbook.worksheets[0]!;
}

describe('buildXlsxSheet', () => {
  it('escribe los encabezados en negrita y fijos, y conserva los números', async () => {
    const sheet = await open(
      await buildXlsxSheet('Errores', ['fila', 'mensaje'], [[2, 'Falta el correo']]),
    );
    expect(sheet.name).toBe('Errores');
    expect(sheet.getRow(1).values).toEqual([undefined, 'fila', 'mensaje']);
    expect(sheet.getCell('A1').font.bold).toBe(true);
    expect(sheet.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
    expect(sheet.getCell('A2').value).toBe(2);
    expect(sheet.getCell('A2').type).toBe(ExcelJS.ValueType.Number);
  });

  it.each(['=1+1', '+57 300', '-1', '@SUM(A1)'])('deja "%s" como texto', async (text) => {
    const sheet = await open(await buildXlsxSheet('Hoja', ['valor'], [[text]]));
    const cell = sheet.getCell('A2');
    expect(cell.type).toBe(ExcelJS.ValueType.String);
    expect(cell.value).toBe(text);
    expect(cell.formula).toBeUndefined();
  });

  it('ajusta el ancho de las columnas con un tope', async () => {
    const sheet = await open(await buildXlsxSheet('Hoja', ['a', 'b'], [['x', 'y'.repeat(200)]]));
    expect(sheet.getColumn(1).width).toBe(10);
    expect(sheet.getColumn(2).width).toBe(50);
  });
});
