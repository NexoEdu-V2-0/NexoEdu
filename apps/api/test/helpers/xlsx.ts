import ExcelJS from 'exceljs';
import type { Response, Test } from 'supertest';

/**
 * Hace que supertest entregue el cuerpo como `Buffer`: un .xlsx es binario y
 * leerlo como texto lo dañaría.
 * @param test petición de supertest aún sin enviar.
 * @returns la misma petición, lista para seguir encadenando.
 */
export function asBinary(test: Test): Test {
  return test.buffer(true).parse((res, done) => {
    const chunks: Buffer[] = [];
    res.on('data', (chunk: Buffer) => chunks.push(chunk));
    res.on('end', () => done(null, Buffer.concat(chunks)));
  });
}

/**
 * Abre el Excel de una respuesta pedida con {@link asBinary}.
 * @param response respuesta con el archivo en `body`.
 * @returns las filas de la primera hoja, con los encabezados en la primera.
 */
export async function readRows(response: Response): Promise<ExcelJS.CellValue[][]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(response.body as ExcelJS.Buffer);
  const rows: ExcelJS.CellValue[][] = [];
  workbook.worksheets[0]!.eachRow((row) => {
    // exceljs numera las columnas desde 1: la posición 0 siempre viene vacía.
    rows.push((row.values as ExcelJS.CellValue[]).slice(1));
  });
  return rows;
}
