import ExcelJS from 'exceljs';
import { cellToText } from './cell-text';
import type { ReadResult, ReadRow } from './reader.types';

/**
 * Lee la primera hoja de un archivo Excel (.xlsx) que está en memoria.
 * La primera fila son los encabezados; las filas totalmente vacías se ignoran
 * (Excel deja muchas al final cuando alguien borra datos).
 *
 * @param buffer Contenido del archivo.
 * @returns Encabezados y filas con sus celdas como texto.
 * @throws Error si el archivo no se puede abrir como Excel.
 */
export async function readXlsx(buffer: Buffer): Promise<ReadResult> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return { headers: [], rows: [] };

  const headers = readHeaders(sheet);
  const rows: ReadRow[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const values: Record<string, string> = {};
    headers.forEach((header, index) => {
      values[header] = cellToText(row.getCell(index + 1).value);
    });
    if (Object.values(values).some((value) => value !== '')) {
      rows.push({ rowNumber, values });
    }
  });
  return { headers, rows };
}

/** Encabezados de la fila 1, hasta la última columna que tenga algo. */
function readHeaders(sheet: ExcelJS.Worksheet): string[] {
  const firstRow = sheet.getRow(1);
  const headers: string[] = [];
  for (let column = 1; column <= firstRow.cellCount; column++) {
    headers.push(cellToText(firstRow.getCell(column).value));
  }
  // Quita las columnas vacías del final: no son encabezados, son formato sobrante.
  while (headers.length > 0 && headers[headers.length - 1] === '') headers.pop();
  return headers;
}
