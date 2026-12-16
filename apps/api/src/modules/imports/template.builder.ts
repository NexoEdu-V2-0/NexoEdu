import { IMPORT_COLUMNS, type CatalogsResponse, type ImportColumn } from '@nexoedu/shared';
import ExcelJS from 'exceljs';

/** Filas con lista desplegable cuando no se indica otro máximo (el valor por defecto de IMPORT_MAX_ROWS). */
export const TEMPLATE_ROWS = 5000;

/** Marca de orden de bytes UTF-8: sin ella Excel abre el CSV con las tildes rotas. */
const UTF8_BOM = Buffer.from([0xef, 0xbb, 0xbf]);

/** Nombres de las hojas del libro. */
export const TEMPLATE_SHEETS = {
  students: 'Estudiantes',
  instructions: 'Instrucciones',
  lists: 'Listas',
} as const;

/** Columnas que se guardan como texto para que Excel no las "arregle" (fechas, ceros a la izquierda). */
const TEXT_COLUMNS = [
  'numero_documento',
  'fecha_nacimiento',
  'telefono',
  'grado',
  'grupo',
] as const;

/** Qué lista de la hoja "Listas" alimenta el desplegable de cada columna. */
const LIST_COLUMN_BY_HEADER: Record<string, string> = {
  tipo_documento: 'A',
  genero: 'B',
  grado: 'C',
  localidad: 'D',
  barrio: 'E',
  por_graduarse: 'F',
};

/** Una lista de la hoja "Listas": su título y sus valores. */
interface ListColumn {
  title: string;
  values: string[];
}

/** Arma las seis listas, en el mismo orden de {@link LIST_COLUMN_BY_HEADER}. */
function buildLists(catalogs: CatalogsResponse): ListColumn[] {
  return [
    { title: 'tipo_documento', values: catalogs.documentTypes.map((item) => item.code) },
    { title: 'genero', values: catalogs.genders.map((item) => item.code) },
    { title: 'grado', values: catalogs.grades.map((item) => item.code) },
    { title: 'localidad', values: catalogs.localities.map((item) => item.name) },
    { title: 'barrio', values: catalogs.neighborhoods.map((item) => item.name) },
    { title: 'por_graduarse', values: ['SI', 'NO'] },
  ];
}

/** Ancho de columna según el tipo de dato (en caracteres). */
function widthOf(column: ImportColumn): number {
  return Math.max(column.header.length + 4, column.example.length + 4, 16);
}

/** Hoja "Estudiantes": solo encabezados (negrita, fila fija), formato de texto y listas desplegables. */
function addStudentsSheet(workbook: ExcelJS.Workbook, lists: ListColumn[], maxRows: number): void {
  const sheet = workbook.addWorksheet(TEMPLATE_SHEETS.students, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  sheet.columns = IMPORT_COLUMNS.map((column) => ({
    header: column.header,
    key: column.key,
    width: widthOf(column),
  }));
  sheet.getRow(1).font = { bold: true };

  IMPORT_COLUMNS.forEach((column, index) => {
    const letter = sheet.getColumn(index + 1).letter;
    if ((TEXT_COLUMNS as readonly string[]).includes(column.header)) {
      // Se aplica a la columna completa: así también cubre filas que pasen del máximo.
      sheet.getColumn(index + 1).numFmt = '@';
    }

    const listLetter = LIST_COLUMN_BY_HEADER[column.header];
    if (!listLetter) return;
    const list = lists[listLetter.charCodeAt(0) - 'A'.charCodeAt(0)];
    // Una lista vacía igual necesita al menos una celda para que el rango sea válido.
    const lastRow = Math.max(list.values.length, 1) + 1;
    for (let row = 2; row <= maxRows + 1; row++) {
      sheet.getCell(`${letter}${row}`).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [`${TEMPLATE_SHEETS.lists}!$${listLetter}$2:$${listLetter}$${lastRow}`],
        showErrorMessage: true,
        errorStyle: 'stop',
        errorTitle: 'Valor no válido',
        error: `Elige un valor de la lista para la columna ${column.header}.`,
      };
    }
  });
}

/** Hoja "Instrucciones": una nota arriba y una fila por columna. */
function addInstructionsSheet(workbook: ExcelJS.Workbook): void {
  const sheet = workbook.addWorksheet(TEMPLATE_SHEETS.instructions);
  const notes = [
    'Llena la hoja "Estudiantes" desde la fila 2, un estudiante por fila. No cambies los encabezados ni su orden.',
    'Tipo de documento, género y grado se escriben con su CÓDIGO (TI, M, 11). Localidad y barrio se escriben con su NOMBRE. Todos salen de las listas desplegables.',
    'La carga es de todo o nada: si una sola fila tiene errores no se guarda ningún estudiante y se te muestran los errores por fila para que los corrijas.',
  ];
  notes.forEach((note, index) => {
    sheet.mergeCells(index + 1, 1, index + 1, 4);
    const cell = sheet.getCell(index + 1, 1);
    cell.value = note;
    cell.alignment = { wrapText: true, vertical: 'top' };
    sheet.getRow(index + 1).height = 32;
  });

  const headerRow = sheet.getRow(notes.length + 2);
  headerRow.values = ['Columna', 'Obligatorio', 'Descripción', 'Ejemplo'];
  headerRow.font = { bold: true };
  IMPORT_COLUMNS.forEach((column) => {
    sheet.addRow([
      column.header,
      column.required ? 'Sí' : 'No',
      column.description,
      column.example,
    ]);
  });

  sheet.getColumn(1).width = 22;
  sheet.getColumn(2).width = 14;
  sheet.getColumn(3).width = 80;
  sheet.getColumn(4).width = 26;
  sheet.getColumn(3).alignment = { wrapText: true, vertical: 'top' };
}

/** Hoja oculta "Listas": una columna por catálogo, con el título en la fila 1. */
function addListsSheet(workbook: ExcelJS.Workbook, lists: ListColumn[]): void {
  // veryHidden: el administrador no la ve ni desde "Mostrar hoja", así no la edita por error.
  const sheet = workbook.addWorksheet(TEMPLATE_SHEETS.lists, { state: 'veryHidden' });
  lists.forEach((list, index) => {
    const column = sheet.getColumn(index + 1);
    column.width = 24;
    sheet.getCell(1, index + 1).value = list.title;
    list.values.forEach((value, row) => {
      sheet.getCell(row + 2, index + 1).value = value;
    });
  });
}

/**
 * Genera la plantilla oficial en Excel.
 * @param catalogs Catálogos activos (de `CatalogService.getAll()`) para las listas desplegables.
 * @param maxRows Filas con lista desplegable; debe ser el máximo de una carga (`IMPORT_MAX_ROWS`).
 * @returns El archivo .xlsx en memoria.
 */
export async function buildXlsxTemplate(
  catalogs: CatalogsResponse,
  maxRows: number = TEMPLATE_ROWS,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const lists = buildLists(catalogs);
  addStudentsSheet(workbook, lists, maxRows);
  addInstructionsSheet(workbook);
  addListsSheet(workbook, lists);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/**
 * Genera la plantilla oficial en CSV: UTF-8 con BOM (para que Excel respete
 * las tildes), separada por comas y con solo la línea de encabezados.
 * @returns El archivo .csv en memoria.
 */
export function buildCsvTemplate(): Buffer {
  // Sin fila de ejemplo a propósito: si el administrador olvida borrarla, se
  // importaría como un estudiante real.
  const header = IMPORT_COLUMNS.map((column) => column.header).join(',');
  return Buffer.concat([UTF8_BOM, Buffer.from(`${header}\r\n`, 'utf8')]);
}
