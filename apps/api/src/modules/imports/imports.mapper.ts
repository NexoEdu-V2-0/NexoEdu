import {
  type ImportBatchDetail,
  type ImportBatchSummary,
  type ImportInvitationsForecast,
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
  unchangedCount: number | null;
  uploadedByUserId: string;
  createdAt: Date;
  finishedAt: Date | null;
  invitationsSent: number | null;
  invitationsSentAt: Date | null;
}

/** Fila de `import_errors` tal como la entrega el repositorio. */
export interface ImportErrorRow {
  rowNumber: number;
  column: string | null;
  code: string;
  message: string;
}

/**
 * Convierte un lote de la base al resumen del contrato (fechas ISO, sin datos internos).
 * @param row lote de la base.
 * @param uploadedByEmail correo de quien lo subió; no llega si la cuenta ya no existe.
 */
export function toBatchSummary(row: ImportBatchRow, uploadedByEmail?: string): ImportBatchSummary {
  return {
    id: row.id,
    fileName: row.fileName,
    status: row.status,
    totalRows: row.totalRows,
    errorCount: row.errorCount,
    newCount: row.newCount,
    updateCount: row.updateCount,
    importedCount: row.importedCount,
    unchangedCount: row.unchangedCount,
    // Lo llena HU-38 al confirmar la carga; antes de eso no hay invitaciones.
    invitationsPending: null,
    uploadedByUserId: row.uploadedByUserId,
    uploadedByEmail,
    createdAt: row.createdAt.toISOString(),
    // El archivo se revisa completo en la misma petición que lo sube, y el lote se
    // guarda ya revisado (VALID o INVALID). Por eso la revisión termina al crearlo.
    validatedAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
    invitationsSent: row.invitationsSent,
    invitationsSentAt: row.invitationsSentAt?.toISOString() ?? null,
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

/**
 * Arma el detalle de un lote: su resumen más los errores por fila.
 * @param row lote de la base.
 * @param errors errores por fila (vacío si el lote es VALID).
 * @param extras correo de quien lo subió y pronóstico de invitaciones (solo con el lote VALID).
 */
export function toBatchDetail(
  row: ImportBatchRow,
  errors: ImportErrorRow[],
  extras: { uploadedByEmail?: string; invitationsForecast?: ImportInvitationsForecast | null } = {},
): ImportBatchDetail {
  return {
    ...toBatchSummary(row, extras.uploadedByEmail),
    errors: toRowErrors(errors),
    invitationsForecast: extras.invitationsForecast ?? null,
  };
}
