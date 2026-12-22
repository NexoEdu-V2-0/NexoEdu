import {
  type ImportBatchDetail,
  type ImportFailureReason,
  type ImportBatchSummary,
  type ImportInvitationsForecast,
  type ImportRowError,
  type ImportRowErrorCode,
  type ImportStatus,
} from '@nexoedu/shared';
import type { InvitationCounts } from './import-invitations.rules';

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
  progress: number;
  failureReason: ImportFailureReason | null;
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
 * @param counts conteos de `import_invitations`; los lotes anteriores a HU-39 no tienen.
 */
export function toBatchSummary(
  row: ImportBatchRow,
  uploadedByEmail?: string,
  counts?: InvitationCounts,
): ImportBatchSummary {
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
    invitationsPending: counts?.invitationsPending ?? null,
    invitationsTotal: counts?.invitationsTotal ?? null,
    invitationsFailed: counts?.invitationsFailed ?? null,
    uploadedByUserId: row.uploadedByUserId,
    uploadedByEmail,
    createdAt: row.createdAt.toISOString(),
    // No hay columna para el fin de la revisión (confirmar reescribe `finishedAt`), así que
    // se muestra la fecha de creación; en la cola la diferencia son segundos.
    validatedAt: row.status === 'VALIDATING' ? null : row.createdAt.toISOString(),
    progress: row.progress,
    failureReason: row.failureReason,
    finishedAt: row.finishedAt?.toISOString() ?? null,
    // Las columnas del lote solo tienen dato en las cargas anteriores a HU-39.
    invitationsSent: counts ? counts.invitationsSent : row.invitationsSent,
    invitationsSentAt: counts
      ? counts.invitationsSentAt
      : (row.invitationsSentAt?.toISOString() ?? null),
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
 * @param extras correo de quien lo subió, pronóstico de invitaciones (solo con el lote VALID)
 *   y conteos de invitaciones.
 */
export function toBatchDetail(
  row: ImportBatchRow,
  errors: ImportErrorRow[],
  extras: {
    uploadedByEmail?: string;
    invitationsForecast?: ImportInvitationsForecast | null;
    counts?: InvitationCounts;
  } = {},
): ImportBatchDetail {
  return {
    ...toBatchSummary(row, extras.uploadedByEmail, extras.counts),
    errors: toRowErrors(errors),
    invitationsForecast: extras.invitationsForecast ?? null,
  };
}
