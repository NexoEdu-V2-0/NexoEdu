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
      data: { status: 'IMPORTING' },
    });
    return count === 1;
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

  /** Deja el lote IMPORTED con sus conteos y borra sus filas (ya no hacen falta). */
  async completeBatch(
    tx: ImportTransaction,
    id: string,
    importedCount: number,
    unchangedCount: number,
    finishedAt: Date,
  ): Promise<void> {
    await tx.importBatch.update({
      where: { id },
      data: { status: 'IMPORTED', importedCount, unchangedCount, finishedAt },
    });
    await tx.importRow.deleteMany({ where: { batchId: id } });
  }

  /**
   * Marca el lote FAILED y borra sus filas: un lote fallido no se reintenta (hay
   * que subir el archivo otra vez) y esas filas son datos de menores que no
   * conviene dejar guardados. Va fuera de la transacción de la carga, porque esa
   * ya se revirtió y este cambio tiene que quedar guardado.
   */
  /**
   * Anota cuántas invitaciones de la carga se le entregaron al servicio de correo.
   * @param id lote ya confirmado.
   * @param sent invitaciones entregadas.
   * @param sentAt momento de la entrega.
   */
  async recordInvitations(id: string, sent: number, sentAt: Date): Promise<void> {
    await this.tenants.forCurrentTenant().importBatch.update({
      where: { id },
      data: { invitationsSent: sent, invitationsSentAt: sentAt },
    });
  }

  async markFailed(id: string, finishedAt: Date): Promise<void> {
    const db = this.tenants.forCurrentTenant();
    const { count } = await db.importBatch.updateMany({
      where: { id, status: 'IMPORTING' },
      data: { status: 'FAILED', finishedAt },
    });
    if (count === 1) await db.importRow.deleteMany({ where: { batchId: id } });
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
