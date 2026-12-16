import { Injectable } from '@nestjs/common';
import type { ImportRowAction, ImportRowError, ImportStatus } from '@nexoedu/shared';
import type { Prisma } from '../../generated/tenant/client';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import type { ImportBatchRow, ImportErrorRow } from './imports.mapper';

/** Datos de un lote nuevo; el estado y los contadores los pone cada método. */
export interface NewImportBatch {
  fileName: string;
  fileSha256: string;
  totalRows: number;
  uploadedByUserId: string;
  finishedAt: Date;
  /** Filas que crearían estudiantes (solo un lote VALID las cuenta). */
  newCount?: number;
  /** Filas que actualizarían estudiantes (solo un lote VALID las cuenta). */
  updateCount?: number;
}

/** Una fila válida lista para guardarse en `import_rows`. */
export interface NewImportRow {
  rowNumber: number;
  action: ImportRowAction;
  data: Prisma.InputJsonObject;
}

/** Campos del lote que salen de la base; nada más. */
const BATCH_SELECT = {
  id: true,
  fileName: true,
  status: true,
  totalRows: true,
  errorCount: true,
  newCount: true,
  updateCount: true,
  importedCount: true,
  uploadedByUserId: true,
  createdAt: true,
  finishedAt: true,
} as const;

/**
 * Lotes de carga masiva del colegio de la petición. Siempre usa
 * `forCurrentTenant()`: el colegio sale de la membresía del usuario, por eso
 * aquí no hay ningún parámetro de colegio.
 */
@Injectable()
export class ImportsRepository {
  constructor(private readonly tenants: TenantPrismaFactory) {}

  /**
   * Guarda un lote INVALID con sus errores. No guarda ninguna fila.
   * Es una sola escritura anidada, así que Prisma la ejecuta en una transacción.
   */
  createInvalidBatch(batch: NewImportBatch, errors: ImportRowError[]): Promise<ImportBatchRow> {
    return this.tenants.forCurrentTenant().importBatch.create({
      data: {
        ...this.batchData(batch, 'INVALID'),
        errorCount: errors.length,
        errors: { createMany: { data: errors } },
      },
      select: BATCH_SELECT,
    });
  }

  /** Guarda un lote VALID con sus filas normalizadas, todo en una sola transacción. */
  createValidBatch(batch: NewImportBatch, rows: NewImportRow[]): Promise<ImportBatchRow> {
    return this.tenants.forCurrentTenant().importBatch.create({
      data: {
        ...this.batchData(batch, 'VALID'),
        rows: { createMany: { data: rows } },
      },
      select: BATCH_SELECT,
    });
  }

  /** Una página del historial, del lote más reciente al más antiguo, con el total. */
  async findPage(
    page: number,
    pageSize: number,
  ): Promise<{ items: ImportBatchRow[]; total: number }> {
    const db = this.tenants.forCurrentTenant();
    const [items, total] = await Promise.all([
      db.importBatch.findMany({
        select: BATCH_SELECT,
        // El id desempata lotes con la misma fecha para que las páginas no se mezclen.
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.importBatch.count(),
    ]);
    return { items, total };
  }

  /** Un lote del colegio, o null si no existe en este colegio. */
  findById(id: string): Promise<ImportBatchRow | null> {
    return this.tenants
      .forCurrentTenant()
      .importBatch.findUnique({ where: { id }, select: BATCH_SELECT });
  }

  /** Errores de un lote, por fila y luego por columna. */
  findErrors(batchId: string): Promise<ImportErrorRow[]> {
    return this.tenants.forCurrentTenant().importError.findMany({
      where: { batchId },
      select: { rowNumber: true, column: true, code: true, message: true },
      orderBy: [{ rowNumber: 'asc' }, { column: 'asc' }],
    });
  }

  /** Campos comunes de un lote nuevo. */
  private batchData(batch: NewImportBatch, status: ImportStatus) {
    return {
      fileName: batch.fileName,
      fileSha256: batch.fileSha256,
      status,
      totalRows: batch.totalRows,
      newCount: batch.newCount ?? 0,
      updateCount: batch.updateCount ?? 0,
      uploadedByUserId: batch.uploadedByUserId,
      finishedAt: batch.finishedAt,
    };
  }
}
