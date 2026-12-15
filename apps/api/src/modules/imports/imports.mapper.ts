import {
  type ImportBatchDetail,
  type ImportBatchSummary,
  type ImportRowError,
  type ImportRowErrorCode,
  type ImportStatus,
} from '@nexoedu/shared';

/** Fila de `import_batches` tal como la entrega el repositorio. */
export interface ImportBatchRow {
  id: string;
  fileName: string;
  status: ImportStatus;
  totalRows: number;
  errorCount: number;
  newCount: number;
  updateCount: number;
  importedCount: number;
  uploadedByUserId: string;
  createdAt: Date;
  finishedAt: Date | null;
}

/** Fila de `import_errors` tal como la entrega el repositorio. */
export interface ImportErrorRow {
  rowNumber: number;
  column: string | null;
  code: string;
  message: string;
}

/** Convierte un lote de la base al resumen del contrato (fechas ISO, sin datos internos). */
export function toBatchSummary(row: ImportBatchRow): ImportBatchSummary {
  return {
    id: row.id,
    fileName: row.fileName,
    status: row.status,
    totalRows: row.totalRows,
    errorCount: row.errorCount,
    newCount: row.newCount,
    updateCount: row.updateCount,
    importedCount: row.importedCount,
    // Lo llena HU-38 al confirmar la carga; antes de eso no hay invitaciones.
    invitationsPending: null,
    uploadedByUserId: row.uploadedByUserId,
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
  };
}

/** Convierte las filas de `import_errors` al contrato. */
export function toRowErrors(rows: ImportErrorRow[]): ImportRowError[] {
  // El código lo escribimos nosotros desde ImportRowErrorCode, por eso el cast es seguro.
  return rows.map((row) => ({
    rowNumber: row.rowNumber,
    column: row.column,
    code: row.code as ImportRowErrorCode,
    message: row.message,
  }));
}

/** Arma el detalle de un lote: su resumen más los errores por fila. */
export function toBatchDetail(row: ImportBatchRow, errors: ImportErrorRow[]): ImportBatchDetail {
  return { ...toBatchSummary(row), errors: toRowErrors(errors) };
}
