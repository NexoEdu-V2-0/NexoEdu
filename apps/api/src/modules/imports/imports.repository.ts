import { Injectable } from '@nestjs/common';
import type { ImportRowAction, ImportRowError, ImportStatus } from '@nexoedu/shared';
import type { Prisma } from '../../generated/tenant/client';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import type {
  ConfirmRow,
  ImportRowData,
  NewStudentData,
  StoredStudentFields,
  StudentUpdateData,
} from './import-confirm.rules';
import type { ImportSort } from './imports-list.rules';
import type { ImportBatchRow, ImportErrorRow } from './imports.mapper';

/** Transacción abierta en el schema del colegio; el servicio solo la pasa de mano en mano. */
export type ImportTransaction = Prisma.TransactionClient;

/** Página del historial con sus filtros, ya validados por el DTO. */
export interface ImportPageQuery {
  page: number;
  pageSize: number;
  search?: string;
  status?: ImportStatus;
  sort: ImportSort;
}

/** Un estudiante del colegio con los campos que una carga puede cambiar. */
export interface StoredStudent extends StoredStudentFields {
  id: string;
  documentNumber: string;
}

/**
 * Tiempo máximo de la transacción de confirmación. Un lote puede traer 5.000
 * filas y Prisma corta a los 5 s por defecto, que no alcanzan.
 */
const CONFIRM_TRANSACTION_TIMEOUT_MS = 5 * 60 * 1000;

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

/** Un lote que se va a validar en la cola: todavía no tiene resultado. */
export interface NewValidatingBatch {
  fileName: string;
  fileSha256: string;
  totalRows: number;
  uploadedByUserId: string;
  fileData: Buffer;
}

/** Resultado de la validación que se le guarda a un lote en VALIDATING. */
export type ValidationResult =
  | { status: 'INVALID'; errors: ImportRowError[]; finishedAt: Date }
  | {
      status: 'VALID';
      rows: NewImportRow[];
      newCount: number;
      updateCount: number;
      finishedAt: Date;
    };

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
  unchangedCount: true,
  uploadedByUserId: true,
  createdAt: true,
  finishedAt: true,
  invitationsSent: true,
  invitationsSentAt: true,
  progress: true,
  failureReason: true,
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

  /** Guarda un lote en VALIDATING con el archivo, para que lo revise el worker. */
  createValidatingBatch(batch: NewValidatingBatch): Promise<ImportBatchRow> {
    const { fileData, ...data } = batch;
    return this.tenants.forCurrentTenant().importBatch.create({
      data: { ...data, status: 'VALIDATING', progress: 0, fileData: new Uint8Array(fileData) },
      select: BATCH_SELECT,
    });
  }

  /** El archivo guardado de un lote, o null si ya no lo tiene. */
  async findFile(id: string): Promise<{ fileName: string; buffer: Buffer } | null> {
    const batch = await this.tenants.forCurrentTenant().importBatch.findUnique({
      where: { id },
      select: { fileName: true, fileData: true },
    });
    if (!batch?.fileData) return null;
    return { fileName: batch.fileName, buffer: Buffer.from(batch.fileData) };
  }

  /**
   * Guarda el resultado de la validación, todo junto, y borra el archivo. El UPDATE
   * es condicional: si el trabajo corrió dos veces, el segundo no escribe nada.
   * @returns false si el lote ya no estaba en VALIDATING.
   */
  finishValidation(id: string, result: ValidationResult): Promise<boolean> {
    return this.transaction(async (tx) => {
      const counts =
        result.status === 'VALID'
          ? { newCount: result.newCount, updateCount: result.updateCount }
          : { errorCount: result.errors.length };
      const { count } = await tx.importBatch.updateMany({
        where: { id, status: 'VALIDATING' },
        data: {
          ...counts,
          status: result.status,
          finishedAt: result.finishedAt,
          progress: 100,
          fileData: null,
        },
      });
      if (count === 0) return false;
      if (result.status === 'VALID') {
        await tx.importRow.createMany({
          data: result.rows.map((row) => ({ ...row, batchId: id })),
        });
      } else {
        await tx.importError.createMany({
          data: result.errors.map((error) => ({ ...error, batchId: id })),
        });
      }
      return true;
    });
  }

  /**
   * Mueve la barra de avance, solo hacia adelante y solo mientras el lote siga en ese
   * estado. Va fuera de cualquier transacción para que se vea mientras se procesa.
   */
  async saveProgress(
    id: string,
    status: 'VALIDATING' | 'IMPORTING',
    progress: number,
  ): Promise<void> {
    await this.tenants.forCurrentTenant().importBatch.updateMany({
      where: { id, status, progress: { lt: progress } },
      data: { progress },
    });
  }

  /** Una página del historial con su búsqueda, filtro de estado y orden, más el total. */
  async findPage(query: ImportPageQuery): Promise<{ items: ImportBatchRow[]; total: number }> {
    const db = this.tenants.forCurrentTenant();
    const where: Prisma.ImportBatchWhereInput = {
      status: query.status,
      fileName: query.search ? { contains: query.search, mode: 'insensitive' } : undefined,
    };
    const [items, total] = await Promise.all([
      db.importBatch.findMany({
        where,
        select: BATCH_SELECT,
        // El id desempata lotes con el mismo valor para que las páginas no se mezclen.
        orderBy: [toOrderBy(query.sort), { id: query.sort.direction }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      db.importBatch.count({ where }),
    ]);
    return { items, total };
  }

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

  /**
   * Reclama el lote para importarlo: pasa de VALID a IMPORTING en un solo UPDATE
   * condicional. Si dos confirmaciones llegan a la vez, solo una afecta la fila.
   * @returns true si este llamador se quedó con el lote.
   */
  async claimForConfirmation(id: string): Promise<boolean> {
    const { count } = await this.tenants.forCurrentTenant().importBatch.updateMany({
      where: { id, status: 'VALID' },
      // finishedAt traía la fecha de la validación: el lote vuelve a estar sin terminar.
      data: { status: 'IMPORTING', progress: 0, finishedAt: null },
    });
    return count === 1;
  }

  /**
   * Reclama un lote que falló por el worker para volver a procesarlo. Con el archivo
   * guardado falló la validación; sin él, la confirmación. Como el UPDATE es
   * condicional, de dos reintentos a la vez solo gana uno.
   * @returns el estado en el que quedó, o null si no se pudo reclamar.
   */
  async claimForRetry(id: string): Promise<'VALIDATING' | 'IMPORTING' | null> {
    const db = this.tenants.forCurrentTenant();
    const failed = { id, status: 'FAILED', failureReason: 'WORKER_ERROR' } as const;
    const reset = { failureReason: null, finishedAt: null, progress: 0 };
    const validation = await db.importBatch.updateMany({
      where: { ...failed, fileData: { not: null } },
      data: { ...reset, status: 'VALIDATING' },
    });
    if (validation.count === 1) return 'VALIDATING';
    const confirmation = await db.importBatch.updateMany({
      where: { ...failed, fileData: null },
      data: { ...reset, status: 'IMPORTING' },
    });
    return confirmation.count === 1 ? 'IMPORTING' : null;
  }

  /** Filas guardadas del lote, en el orden del archivo. */
  async findRows(batchId: string): Promise<ConfirmRow[]> {
    const rows = await this.tenants.forCurrentTenant().importRow.findMany({
      where: { batchId },
      select: { rowNumber: true, action: true, data: true },
      orderBy: { rowNumber: 'asc' },
    });
    // `data` lo escribió la validación (HU-37) con esta misma forma, por eso el cast.
    return rows.map((row) => ({ ...row, data: row.data as unknown as ImportRowData }));
  }

  /**
   * Abre la transacción del colegio (ADR 0008). Lo que se escriba con `tx`,
   * incluido el SQL de `public`, se confirma junto o se revierte junto.
   */
  transaction<T>(work: (tx: ImportTransaction) => Promise<T>): Promise<T> {
    return this.tenants
      .forCurrentTenant()
      .$transaction(work, { timeout: CONFIRM_TRANSACTION_TIMEOUT_MS });
  }

  /** Inserta un bloque de estudiantes nuevos. */
  async createStudents(tx: ImportTransaction, students: NewStudentData[]): Promise<void> {
    await tx.student.createMany({ data: students });
  }

  /** Estudiantes del colegio con esos documentos, con los campos que la carga puede cambiar. */
  findStudentsByDocuments(
    tx: ImportTransaction,
    documentNumbers: string[],
  ): Promise<StoredStudent[]> {
    return tx.student.findMany({
      where: { documentNumber: { in: documentNumbers } },
      select: {
        id: true,
        documentNumber: true,
        firstNames: true,
        lastNames: true,
        birthDate: true,
        genderCode: true,
        phone: true,
        address: true,
        localityId: true,
        neighborhoodId: true,
        gradeCode: true,
        groupName: true,
        readyToGraduate: true,
      },
    });
  }

  /** Actualiza los datos de un estudiante. */
  async updateStudent(tx: ImportTransaction, id: string, data: StudentUpdateData): Promise<void> {
    await tx.student.update({
      where: { id },
      data: { ...data, birthDate: new Date(data.birthDate) },
    });
  }

  /**
   * Deja el lote IMPORTED con sus conteos y borra sus filas (ya no hacen falta).
   * @returns false si el lote ya no estaba en IMPORTING (otro trabajo lo terminó); quien
   *   llama debe revertir la transacción.
   */
  async completeBatch(
    tx: ImportTransaction,
    id: string,
    importedCount: number,
    unchangedCount: number,
    finishedAt: Date,
  ): Promise<boolean> {
    const { count } = await tx.importBatch.updateMany({
      where: { id, status: 'IMPORTING' },
      data: { status: 'IMPORTED', importedCount, unchangedCount, finishedAt, progress: 100 },
    });
    if (count === 0) return false;
    await tx.importRow.deleteMany({ where: { batchId: id } });
    return true;
  }

  /**
   * Marca el lote FAILED por un choque de datos y borra sus filas: no se reintenta
   * (hay que subir el archivo otra vez) y esas filas son datos de menores que no
   * conviene dejar guardados. Va fuera de la transacción de la carga, porque esa
   * ya se revirtió y este cambio tiene que quedar guardado.
   */
  async markConflict(id: string, finishedAt: Date): Promise<void> {
    const db = this.tenants.forCurrentTenant();
    const { count } = await db.importBatch.updateMany({
      where: { id, status: 'IMPORTING' },
      data: { status: 'FAILED', failureReason: 'CONFLICT', finishedAt },
    });
    if (count === 1) await db.importRow.deleteMany({ where: { batchId: id } });
  }

  /**
   * Marca el lote FAILED porque el proceso se cayó. A propósito conserva el archivo o
   * las filas: son lo que necesita el reintento para seguir.
   */
  async markWorkerError(id: string, finishedAt: Date): Promise<void> {
    await this.tenants.forCurrentTenant().importBatch.updateMany({
      where: { id, status: { in: ['VALIDATING', 'IMPORTING'] } },
      data: { status: 'FAILED', failureReason: 'WORKER_ERROR', finishedAt },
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
      // Estos dos métodos guardan el lote ya revisado.
      progress: 100,
    };
  }
}

/**
 * Traduce el orden pedido a la columna de Prisma. Va campo por campo, sin armar
 * el nombre de la propiedad con el texto de la consulta: así solo se puede ordenar
 * por columnas que escribimos aquí, aunque el DTO dejara pasar otro valor.
 */
function toOrderBy({ field, direction }: ImportSort): Prisma.ImportBatchOrderByWithRelationInput {
  switch (field) {
    case 'fileName':
      return { fileName: direction };
    case 'totalRows':
      return { totalRows: direction };
    case 'errorCount':
      return { errorCount: direction };
    default:
      return { createdAt: direction };
  }
}
