import type { CellValue } from 'exceljs';

/** Rellena con ceros a la izquierda hasta 2 dígitos (mes y día). */
function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Convierte la celda de Excel a texto como la ve una persona.
 * - Fechas: `YYYY-MM-DD`. Excel guarda la fecha a las 00:00 UTC, por eso se lee en UTC.
 * - Números: sin `.0` (por ejemplo 11 y no 11.0).
 * - Fórmulas: su resultado. Texto enriquecido: el texto plano.
 *
 * @param value Valor crudo de la celda.
 * @returns El texto de la celda sin espacios a los lados; `''` si está vacía.
 */
export function cellToText(value: CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    return `${value.getUTCFullYear()}-${twoDigits(value.getUTCMonth() + 1)}-${twoDigits(value.getUTCDate())}`;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'string') return value.trim();
  if ('richText' in value)
    return value.richText
      .map((part) => part.text)
      .join('')
      .trim();
  if ('result' in value) return cellToText(value.result as CellValue);
  if ('text' in value) return String(value.text).trim();
  if ('error' in value) return '';
  return '';
}
