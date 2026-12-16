import { parse } from 'csv-parse/sync';
import type { ReadResult, ReadRow } from './reader.types';

/** Marca de orden de bytes UTF-8 (la plantilla CSV la trae para que Excel respete las tildes). */
const UTF8_BOM = '﻿';

/**
 * Elige el separador mirando la línea de encabezados. Excel en español guarda
 * los CSV con `;`, así que se acepta además de la coma.
 */
function detectDelimiter(text: string): ',' | ';' {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const commas = firstLine.split(',').length;
  const semicolons = firstLine.split(';').length;
  return semicolons > commas ? ';' : ',';
}

/**
 * Lee un archivo CSV que está en memoria. La primera fila son los
 * encabezados; las filas totalmente vacías se ignoran.
 *
 * @param buffer Contenido del archivo, en UTF-8 (con o sin BOM).
 * @returns Encabezados y filas con sus celdas como texto.
 * @throws Error si el CSV está mal formado (por ejemplo, comillas sin cerrar).
 */
export function readCsv(buffer: Buffer): ReadResult {
  let text = buffer.toString('utf8');
  if (text.startsWith(UTF8_BOM)) text = text.slice(1);

  // relax_column_count: una fila corta o larga no debe romper todo el archivo;
  // las celdas que falten quedan vacías y la validación las reporta.
  const records: string[][] = parse(text, {
    delimiter: detectDelimiter(text),
    relax_column_count: true,
    skip_empty_lines: false,
  });
  if (records.length === 0) return { headers: [], rows: [] };

  const headers = records[0].map((header) => header.trim());
  const rows: ReadRow[] = [];
  records.slice(1).forEach((record, index) => {
    const values: Record<string, string> = {};
    headers.forEach((header, column) => {
      values[header] = (record[column] ?? '').trim();
    });
    if (Object.values(values).some((value) => value !== '')) {
      // +2: el encabezado es la fila 1 y index empieza en 0.
      rows.push({ rowNumber: index + 2, values });
    }
  });
  return { headers, rows };
}
