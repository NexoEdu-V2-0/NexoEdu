/** Una fila de datos del archivo, con las celdas ya convertidas a texto. */
export interface ReadRow {
  /** Número de fila como lo ve el administrador en el archivo (el encabezado es la 1). */
  rowNumber: number;
  /** Celdas por encabezado, sin espacios a los lados. Una celda vacía es `''`. */
  values: Record<string, string>;
}

/** Lo que devuelve cualquier lector (Excel o CSV): encabezados y filas con datos. */
export interface ReadResult {
  headers: string[];
  rows: ReadRow[];
}
