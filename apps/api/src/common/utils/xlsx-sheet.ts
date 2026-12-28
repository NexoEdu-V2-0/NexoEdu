import ExcelJS from 'exceljs';

/** Tipo de contenido de un archivo .xlsx. */
export const XLSX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Valor de una celda: texto o número. */
export type XlsxCell = string | number;

const MIN_COLUMN_WIDTH = 10;
const MAX_COLUMN_WIDTH = 50;

/** Ancho según el texto más largo, con un tope para que un mensaje largo no tape la hoja. */
function columnWidth(header: string, rows: XlsxCell[][], index: number): number {
  const longest = rows.reduce(
    (max, row) => Math.max(max, String(row[index] ?? '').length),
    header.length,
  );
  return Math.min(Math.max(longest + 2, MIN_COLUMN_WIDTH), MAX_COLUMN_WIDTH);
}

/**
 * Arma un Excel de una sola hoja, con los encabezados en negrita y fijos al bajar.
 *
 * Los textos se escriben como texto plano, nunca como objeto de fórmula. En un
 * .xlsx el tipo de cada celda va guardado en el archivo, así que un nombre como
 * `=1+1` se muestra tal cual y Excel no lo ejecuta. Por eso aquí no hace falta
 * `csvEscape`, que sí es necesario en CSV porque Excel adivina el tipo al abrirlo.
 *
 * @param sheetName Nombre de la hoja.
 * @param headers Encabezados, en el orden de las columnas.
 * @param rows Filas de celdas en el mismo orden que los encabezados.
 * @returns El archivo .xlsx en memoria.
 */
export async function buildXlsxSheet(
  sheetName: string,
  headers: readonly string[],
  rows: XlsxCell[][],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName, { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.addRow([...headers]).font = { bold: true };
  for (const row of rows) sheet.addRow(row);
  headers.forEach((header, index) => {
    sheet.getColumn(index + 1).width = columnWidth(header, rows, index);
  });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
