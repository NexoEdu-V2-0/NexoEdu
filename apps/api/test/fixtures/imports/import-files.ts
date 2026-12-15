import { IMPORT_COLUMNS } from '@nexoedu/shared';

/**
 * Archivos de ejemplo de la carga masiva (HU-37), generados en código para no
 * guardar binarios en el repo. Todo es ficticio: nombres "Prueba", correos
 * bajo example.test y catálogos que existen en el seed.
 */

/** Una fila de la plantilla, por clave de columna (`documentNumber`, `email`...). */
export type ImportFixtureRow = Record<string, string>;

/** Una fila válida: tipo TI, grado 11, localidad y barrio que existen en el seed. */
export function validImportRow(
  documentNumber: string,
  email: string,
  extra: ImportFixtureRow = {},
): ImportFixtureRow {
  return {
    documentType: 'TI',
    documentNumber,
    firstNames: 'Prueba',
    lastNames: `Carga ${documentNumber}`,
    birthDate: '2010-05-03',
    gender: 'F',
    email,
    phone: '3000000000',
    address: 'Calle 1 # 2-3',
    locality: 'Norte-Centro Histórico',
    neighborhood: 'Abajo',
    grade: '11',
    group: '11A',
    readyToGraduate: 'NO',
    ...extra,
  };
}

/** Texto del CSV con los encabezados de la plantilla y las filas indicadas. */
export function buildImportCsv(rows: ImportFixtureRow[]): Buffer {
  const header = IMPORT_COLUMNS.map((column) => column.header).join(',');
  const lines = rows.map((row) => IMPORT_COLUMNS.map((column) => row[column.key] ?? '').join(','));
  return Buffer.from([header, ...lines].join('\r\n') + '\r\n', 'utf8');
}

/** Un texto cualquiera con extensión .xlsx: no tiene la firma de un zip. */
export function buildFakeXlsx(): Buffer {
  return Buffer.from('esto no es un excel, solo texto', 'utf8');
}
