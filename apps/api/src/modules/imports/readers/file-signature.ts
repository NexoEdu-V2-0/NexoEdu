export type ImportFileType = 'xlsx' | 'csv';

/** Los primeros bytes de todo .xlsx: es un zip ("PK" + 0x03 0x04). */
const ZIP_SIGNATURE = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

/** Cuántos bytes del inicio se revisan para decidir si un archivo es texto. */
const TEXT_SAMPLE_BYTES = 4096;

/**
 * Decide qué tipo de archivo es mirando la extensión Y el contenido.
 * Solo la extensión no basta: alguien puede renombrar cualquier archivo a
 * `.xlsx` y el lector fallaría con un error confuso (o peor).
 *
 * @param fileName Nombre original del archivo.
 * @param buffer Contenido completo del archivo.
 * @returns `'xlsx'`, `'csv'` o `null` si la extensión y el contenido no coinciden.
 */
export function detectImportFileType(fileName: string, buffer: Buffer): ImportFileType | null {
  const name = fileName.trim().toLowerCase();
  const isZip = buffer.subarray(0, 4).equals(ZIP_SIGNATURE);

  if (name.endsWith('.xlsx')) {
    return isZip ? 'xlsx' : null;
  }

  if (name.endsWith('.csv')) {
    // Un texto no trae bytes nulos; un binario (imagen, zip, exe) casi siempre sí.
    const hasNulBytes = buffer.subarray(0, TEXT_SAMPLE_BYTES).includes(0);
    return !isZip && !hasNulBytes ? 'csv' : null;
  }

  return null;
}
