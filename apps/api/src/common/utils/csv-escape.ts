/** Caracteres con los que Excel interpreta una celda como fórmula. */
const FORMULA_STARTS = ['=', '+', '-', '@', '\t', '\r'];

/**
 * Prepara un texto para ponerlo en una celda de un CSV.
 * - Si empieza con `=`, `+`, `-`, `@`, tabulador o retorno, se le antepone `'`
 *   para que Excel no lo ejecute como fórmula (inyección de CSV, OWASP).
 * - Si tiene coma, comillas o salto de línea (o se le antepuso `'`), va entre
 *   comillas dobles y las comillas internas se duplican.
 *
 * @param value Texto de la celda.
 * @returns La celda lista para unir con comas.
 */
export function csvEscape(value: string): string {
  const startsLikeFormula = FORMULA_STARTS.some((start) => value.startsWith(start));
  const safe = startsLikeFormula ? `'${value}` : value;
  const needsQuotes = startsLikeFormula || /[",\r\n]/.test(safe);
  return needsQuotes ? `"${safe.replace(/"/g, '""')}"` : safe;
}
