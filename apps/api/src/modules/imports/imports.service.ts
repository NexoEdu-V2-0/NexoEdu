import { createHash, randomUUID } from 'node:crypto';
import { setImmediate as yieldToEventLoop } from 'node:timers/promises';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ErrorCode,
  type CatalogsResponse,
  type ImportBatchDetail,
  type ImportBatchSummary,
  type ImportRowAction,
  type ImportRowError,
  type ImportTemplateFormat,
  type ListImportsQuery,
  IMPORT_ERRORS_CSV_HEADERS,
  NOTIFICATION_TITLE_MAX_LENGTH,
  type PageResult,
  type RetryImportInvitationsResponse,
} from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { buildXlsxSheet } from '../../common/utils/xlsx-sheet';
import { loadImportsConfig } from '../../config/env';
import { AuditService } from '../../core/audit/audit.service';
import { CatalogService } from '../../core/catalogs/catalog.service';
import { MailService } from '../../infrastructure/mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PublicIdentityWriter } from '../students/public-identity.writer';
import { StudentHistoryService } from '../students/student-history.service';
import { StudentIdentityService } from '../students/student-identity.service';
import { StudentInvitationsService } from '../students/student-invitations.service';
import { isReleased } from '../students/student-reenrollment.rules';
import { StudentReenrollmentWriter } from '../students/student-reenrollment.writer';
import {
  assertTemplateHeaders,
  buildErrorsRows,
  classifyRowsAgainstDatabase,
  findDuplicatesInFile,
  normalizeRow,
  resolveCatalogIds,
  validateRow,
  type NormalizedImportRow,
} from './import.rules';
import { ImportInvitationsRepository } from './import-invitations.repository';
import { importFinishedBody } from './import-invitations.rules';
import { ImportInvitationsService, type InvitationToSend } from './import-invitations.service';
import { IMPORT_JOBS, ImportJobsQueue, type ImportJobName } from './import-jobs.queue';
import {
  CREATE_BLOCK_SIZE,
  chunk,
  findConfirmConflicts,
  isUniqueViolation,
  notConfirmableMessage,
  progressOf,
  toComparableStudent,
  toEnrollmentData,
  toNewStudentData,
  toUpdateData,
  UPDATE_FIELDS,
  type ConfirmRow,
} from './import-confirm.rules';
import { forecastInvitations, parseImportSort } from './imports-list.rules';
import {
  toBatchDetail,
  toBatchSummary,
  toRowErrors,
  type ImportBatchRow,
  type ImportErrorRow,
} from './imports.mapper';
import {
  ImportsRepository,
  type ImportTransaction,
  type NewImportRow,
  type ValidationResult,
} from './imports.repository';
import { readCsv } from './readers/csv.reader';
import { detectImportFileType, type ImportFileType } from './readers/file-signature';
import type { ReadResult } from './readers/reader.types';
import { readXlsx } from './readers/xlsx.reader';
import { buildCsvTemplate, buildXlsxTemplate } from './template.builder';

/** Archivo subido, solo en memoria (nunca se escribe en disco). */
export interface UploadedImportFile {
  originalname: string;
  buffer: Buffer;
  size: number;
}

/** Archivo de errores listo para descargar. */
export interface ErrorsXlsxFile {
  content: Buffer;
  fileName: string;
}

/** Fila ya normalizada, con su número de fila en el archivo. */
interface PreparedRow {
  rowNumber: number;
  row: NormalizedImportRow;
}

/** Archivo listo para descargar. */
export interface TemplateFile {
  buffer: Buffer;
  fileName: string;
  contentType: string;
}

/** Tipo de contenido de cada formato de plantilla. */
const CONTENT_TYPES: Record<ImportTemplateFormat, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv; charset=utf-8',
};

/** Un error de solicitud (400) con su código del contrato. */
function badRequest(code: ErrorCode, message: string, details?: unknown): BadRequestException {
  return new BadRequestException({ code, message, details });
}

/** Lo que dejó la transacción de la confirmación. */
interface ConfirmOutcome {
  /** Cuentas nuevas, para enviarles la invitación después del commit. */
  invitations: InvitationToSend[];
  /** Correos de los retirados que volvieron y ya tenían su cuenta activa. */
  reenrolledEmails: string[];
  createdCount: number;
  updatedCount: number;
  unchangedCount: number;
}

/**
 * Una fila del lote chocó con datos que aparecieron después de validar. Es de uso
 * interno: el servicio la convierte en el 409 sin decir qué documento o correo fue.
 */
class ImportConflictError extends Error {}

/** Un lote que no existe en este colegio (404; nunca decimos si es de otro). */
function batchNotFound(): NotFoundException {
  return new NotFoundException({ code: ErrorCode.NOT_FOUND, message: 'No encontramos esa carga.' });
}

/** Valores sin repetir ni vacíos, para consultar la base una sola vez por cada uno. */
function uniqueNonEmpty(values: string[]): string[] {
  return [...new Set(values.filter((value) => value !== ''))];
}

/** Huella SHA-256 del archivo, para reconocer el mismo archivo subido dos veces. */
function sha256Of(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

/** Ordena los errores por fila y, dentro de la fila, por columna (sin columna primero). */
function sortErrors(errors: ImportRowError[]): ImportRowError[] {
  return [...errors].sort(
    (a, b) => a.rowNumber - b.rowNumber || (a.column ?? '').localeCompare(b.column ?? ''),
  );
}

/**
 * Datos que se guardan en `import_rows`: la fila normalizada con los ids del
 * catálogo, sin el campo auxiliar de validación (en un lote VALID siempre es null).
 */
function toRowData(row: NormalizedImportRow): NewImportRow['data'] {
  const { invalidReadyToGraduate, ...data } = row;
  // Una fila con ese campo lleno tiene error, así que nunca llega a un lote VALID.
  if (invalidReadyToGraduate !== null) throw new Error('Una fila inválida llegó a import_rows.');
  return data;
}

/** Los dos mensajes del 409 al reintentar (aprobados para HU-39). */
const RETRY_AFTER_CONFLICT_MESSAGE =
  'Esta carga no se puede reintentar porque algunos documentos o correos se registraron después de validarla. Vuelve a subir el archivo.';
const NOTHING_TO_RETRY_MESSAGE =
  'Esta carga no tiene nada que reintentar: todavía se está procesando o ya terminó.';

/** El 409 de un reintento que no procede. */
function notRetryable(message: string): ConflictException {
  return new ConflictException({ code: ErrorCode.IMPORT_NOT_RETRYABLE, message });
}

/** El trabajo de la cola que mueve un lote que está en ese estado. */
function jobNameOf(status: 'VALIDATING' | 'IMPORTING'): ImportJobName {
  return status === 'VALIDATING' ? IMPORT_JOBS.VALIDATE : IMPORT_JOBS.CONFIRM;
}

/**
 * Carga masiva de estudiantes: plantilla (HU-36), validación previa (HU-37), confirmación
 * (HU-38) y su procesamiento en la cola (HU-39). Con Redis, validar y confirmar corren en
 * el worker; sin Redis, en la misma petición.
 */
@Injectable()
export class ImportsService {
  private readonly logger = new Logger(ImportsService.name);

  constructor(
    private readonly catalogs: CatalogService,
    private readonly identities: StudentIdentityService,
    private readonly repository: ImportsRepository,
    private readonly identityWriter: PublicIdentityWriter,
    private readonly reenrollment: StudentReenrollmentWriter,
    private readonly studentInvitations: StudentInvitationsService,
    private readonly history: StudentHistoryService,
    private readonly invitations: ImportInvitationsService,
    private readonly invitationRows: ImportInvitationsRepository,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly jobs: ImportJobsQueue,
  ) {}

  /**
   * Genera la plantilla oficial de carga masiva.
   * @param format `xlsx` (con listas desplegables) o `csv` (solo encabezados).
   * @returns El archivo, su nombre y su tipo de contenido.
   */
  async getTemplate(format: ImportTemplateFormat): Promise<TemplateFile> {
    const buffer =
      format === 'csv'
        ? buildCsvTemplate()
        : await buildXlsxTemplate(await this.catalogs.getAll(), loadImportsConfig().maxRows);
    return {
      buffer,
      fileName: `plantilla-estudiantes.${format}`,
      contentType: CONTENT_TYPES[format],
    };
  }

  /**
   * Recibe el archivo. El tipo, los encabezados y la cantidad de filas se revisan de una
   * vez; el resto lo valida el worker (lote en VALIDATING) o, sin Redis, esta misma
   * petición (lote VALID o INVALID). Todo o nada (ADR 0004): si una sola fila falla no se
   * guarda ninguna fila.
   * @param file Archivo en memoria (nunca se escribe en disco).
   * @returns El lote con sus errores por fila (vacío si todavía no es INVALID).
   * @throws BadRequestException (400) `FILE_TYPE_NOT_ALLOWED`, `IMPORT_INVALID_TEMPLATE`,
   *   `IMPORT_TOO_MANY_ROWS` o `VALIDATION_FAILED` si no trae estudiantes.
   */
  async validateUpload(file: UploadedImportFile): Promise<ImportBatchDetail> {
    const read = await this.readUpload(file);
    this.assertRowCount(read.rows.length);

    const uploadedByUserId = RequestContext.getUserOrThrow().id;
    const batch = {
      fileName: file.originalname,
      fileSha256: sha256Of(file.buffer),
      totalRows: read.rows.length,
      uploadedByUserId,
    };
    if (this.jobs.isEnabled()) {
      const saved = await this.repository.createValidatingBatch({
        ...batch,
        fileData: file.buffer,
      });
      const detail = await this.toDetail(saved, []);
      await this.enqueue(IMPORT_JOBS.VALIDATE, saved.id);
      return detail;
    }

    const result = await this.validateRows(read);
    if (result.status === 'INVALID') {
      const saved = await this.repository.createInvalidBatch(
        { ...batch, finishedAt: result.finishedAt },
        result.errors,
      );
      return this.toDetail(saved, result.errors);
    }
    const { rows, newCount, updateCount, finishedAt } = result;
    const saved = await this.repository.createValidBatch(
      { ...batch, newCount, updateCount, finishedAt },
      rows,
    );
    return this.toDetail(saved, []);
  }

  /**
   * Valida un lote que quedó en VALIDATING y guarda el resultado. Si el lote ya no está
   * ahí (trabajo repetido o viejo) no hace nada.
   * @param batchId Lote del colegio del contexto.
   */
  async runValidation(batchId: string): Promise<void> {
    const batch = await this.repository.findById(batchId);
    if (batch?.status !== 'VALIDATING') return;
    const file = await this.repository.findFile(batchId);
    if (!file) return;

    const read = await this.readUpload({
      originalname: file.fileName,
      buffer: file.buffer,
      size: file.buffer.length,
    });
    const result = await this.validateRows(read, (progress) =>
      this.repository.saveProgress(batchId, 'VALIDATING', progress),
    );
    await this.repository.finishValidation(batchId, result);
  }

  /**
   * Importa un lote que quedó en IMPORTING. Si ya no está ahí no hace nada.
   * @param batchId Lote del colegio del contexto.
   * @throws ConflictException (409) `CONFLICT` si un documento o correo se tomó después
   *   de validar; el lote queda FAILED.
   */
  async runConfirmation(batchId: string): Promise<void> {
    const batch = await this.repository.findById(batchId);
    if (batch?.status !== 'IMPORTING') return;
    await this.importAndInvite(batchId);
  }

  /** Deja FAILED (reintentable) un lote que el worker no pudo terminar. */
  async failByWorker(batchId: string): Promise<void> {
    await this.repository.markWorkerError(batchId, new Date());
  }

  /**
   * Vuelve a procesar un lote que falló por el worker, o que sigue en VALIDATING o
   * IMPORTING pero perdió su trabajo de la cola (el Redis gratis no guarda en disco).
   * @returns El resumen: en proceso con Redis, ya terminado sin Redis.
   * @throws NotFoundException (404) si el lote no existe en este colegio.
   * @throws ConflictException (409) `IMPORT_NOT_RETRYABLE` si no hay nada que reintentar,
   *   o `CONFLICT` si sin Redis la importación choca con datos nuevos.
   */
  async retry(batchId: string): Promise<ImportBatchSummary> {
    const batch = await this.repository.findById(batchId);
    if (!batch) throw batchNotFound();
    if (batch.failureReason === 'CONFLICT') throw notRetryable(RETRY_AFTER_CONFLICT_MESSAGE);

    const status = await this.claimRetry(batch);
    await this.audit.log({
      action: 'IMPORT_RETRIED',
      entityType: 'import_batch',
      entityId: batchId,
    });
    const name = jobNameOf(status);
    if (this.jobs.isEnabled()) {
      // El resumen se lee antes de encolar: el worker puede terminar enseguida.
      const summary = await this.getSummary(batchId);
      await this.enqueue(name, batchId);
      return summary;
    }
    await this.runInline(batchId, () =>
      name === IMPORT_JOBS.VALIDATE ? this.runValidation(batchId) : this.runConfirmation(batchId),
    );
    return this.getSummary(batchId);
  }

  /** Decide si el lote se puede reintentar y en qué estado queda para hacerlo. */
  private async claimRetry(batch: ImportBatchRow): Promise<'VALIDATING' | 'IMPORTING'> {
    if (batch.status === 'FAILED') {
      const claimed = await this.repository.claimForRetry(batch.id);
      if (claimed) return claimed;
    } else if (batch.status === 'VALIDATING' || batch.status === 'IMPORTING') {
      // Con un trabajo vivo puede estar esperando su turno: ese no se toca.
      const { id, status } = batch;
      if (this.jobs.isEnabled() && !(await this.jobs.hasLiveJob(jobNameOf(status), id))) {
        return status;
      }
    }
    throw notRetryable(NOTHING_TO_RETRY_MESSAGE);
  }

  /** Encola un trabajo del lote a nombre de quien hace la petición. */
  private enqueue(name: ImportJobName, batchId: string): Promise<void> {
    return this.jobs.enqueue(name, {
      tenantId: RequestContext.getTenantOrThrow().id,
      userId: RequestContext.getUserOrThrow().id,
      batchId,
    });
  }

  /**
   * Procesa en la misma petición (sin Redis). Si algo se cae, el lote queda FAILED y se
   * puede reintentar, igual que en la cola.
   */
  private async runInline(batchId: string, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      // Un choque de datos ya dejó el lote FAILED; markWorkerError no lo cambia.
      await this.failByWorker(batchId).catch(() =>
        this.logger.error('No se pudo marcar una carga como fallida.'),
      );
      throw error;
    }
  }

  /** El resumen de un lote con los conteos de invitaciones. */
  private async getSummary(batchId: string): Promise<ImportBatchSummary> {
    const batch = await this.repository.findById(batchId);
    if (!batch) throw batchNotFound();
    const counts = await this.invitations.countByBatch([batchId]);
    return toBatchSummary(batch, undefined, counts.get(batchId));
  }

  /**
   * Historial de cargas del colegio. Por defecto, de la más reciente a la más antigua.
   * @param query Página, búsqueda por nombre de archivo, estado y orden (ya validados).
   */
  async list(query: ListImportsQuery): Promise<PageResult<ImportBatchSummary>> {
    const { items, total } = await this.repository.findPage({
      page: query.page,
      pageSize: query.pageSize,
      search: query.search || undefined,
      status: query.status,
      sort: parseImportSort(query.sort),
    });
    const emails = await this.identities.findEmailsByUserIds(
      items.map((item) => item.uploadedByUserId),
    );
    const counts = await this.invitations.countByBatch(items.map((item) => item.id));
    return {
      items: items.map((item) =>
        toBatchSummary(item, emails.get(item.uploadedByUserId), counts.get(item.id)),
      ),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /**
   * Un lote con sus errores.
   * @throws NotFoundException (404) si no existe en este colegio. El schema del
   *   colegio ya aísla los datos, así que un lote de otro colegio tampoco se ve.
   */
  async getDetail(id: string): Promise<ImportBatchDetail> {
    const batch = await this.repository.findById(id);
    if (!batch) throw batchNotFound();
    const detail = await this.toDetail(batch, await this.repository.findErrors(id));
    return { ...detail, stalled: await this.isStalled(batch) };
  }

  /** True si el lote dice estar en proceso pero su trabajo ya no existe en la cola. */
  private async isStalled({ id, status }: ImportBatchRow): Promise<boolean> {
    if (status !== 'VALIDATING' && status !== 'IMPORTING') return false;
    if (!this.jobs.isEnabled()) return false;
    try {
      if (await this.jobs.hasLiveJob(jobNameOf(status), id)) return false;
    } catch {
      this.logger.error('No se pudo consultar la cola de cargas.');
      return false;
    }
    // El trabajo pudo terminar entre leer el lote y preguntar por él; si el lote ya
    // cambió de estado, el trabajo que miramos no era el que le toca ahora.
    const current = await this.repository.findById(id);
    return current?.status === status;
  }

  /**
   * Detalle de un lote con lo que pide la pantalla: el correo de quien lo subió y,
   * si el lote está VALID, cuántas invitaciones saldrían hoy al confirmarlo.
   */
  private async toDetail(
    batch: ImportBatchRow,
    errors: ImportErrorRow[],
  ): Promise<ImportBatchDetail> {
    const emails = await this.identities.findEmailsByUserIds([batch.uploadedByUserId]);
    const invitationsForecast =
      batch.status === 'VALID'
        ? forecastInvitations(batch.newCount, await this.remainingMailsToday())
        : null;
    const counts = await this.invitations.countByBatch([batch.id]);
    const detail = toBatchDetail(batch, errors, {
      uploadedByEmail: emails.get(batch.uploadedByUserId),
      invitationsForecast,
      counts: counts.get(batch.id),
    });
    // Recién guardado nunca está atascado; getDetail lo comprueba aparte.
    return { ...detail, stalled: false };
  }

  /** Cupo de correos que queda hoy; si Redis no responde, se pronostica sin tope. */
  private async remainingMailsToday(): Promise<number | null> {
    try {
      return await this.mail.getRemainingToday();
    } catch {
      this.logger.error('No se pudo consultar el cupo diario de correos.');
      return null;
    }
  }

  /**
   * Reporte de errores de un lote en Excel.
   * @throws NotFoundException (404) si el lote no existe en este colegio.
   */
  async getErrorsXlsx(id: string): Promise<ErrorsXlsxFile> {
    const batch = await this.repository.findById(id);
    if (!batch) throw batchNotFound();
    const errors = toRowErrors(await this.repository.findErrors(id));
    return {
      content: await buildXlsxSheet('Errores', IMPORT_ERRORS_CSV_HEADERS, buildErrorsRows(errors)),
      fileName: `errores-carga-${id.slice(0, 8)}.xlsx`,
    };
  }

  /**
   * Confirma un lote VALID: crea los estudiantes nuevos y actualiza los que ya
   * están en el colegio, todo o nada (ADR 0004, 0008 y 0014). Con Redis lo hace el
   * worker y aquí solo se reclama y se encola.
   *
   * Reglas que conviene tener presentes:
   * - El lote se reclama con un UPDATE condicional VALID a IMPORTING, así dos
   *   confirmaciones a la vez no duplican nada.
   * - Una fila UPDATE sin cambios reales no toca al estudiante ni escribe
   *   historial (decisión de Habith, 15 dic), pero sí cuenta en `importedCount`:
   *   `importedCount` son todas las filas aplicadas (nuevas + actualizadas +
   *   sin cambios), así coincide con las filas del archivo.
   * - El correo de una cuenta existente no se cambia: es su login.
   * - Las invitaciones salen después del commit y solo para las cuentas creadas;
   *   cada una queda en `import_invitations` y si un envío falla la carga sigue
   *   IMPORTED.
   * - Quien subió el archivo recibe el aviso apenas se guardan los estudiantes,
   *   sin esperar los correos.
   *
   * @param batchId Lote del colegio de la petición.
   * @returns El resumen del lote: IMPORTING con Redis, IMPORTED sin Redis.
   * @throws NotFoundException (404) si el lote no existe en este colegio.
   * @throws ConflictException (409) `IMPORT_NOT_CONFIRMABLE` si el lote no está VALID, o
   *   `CONFLICT` (solo sin Redis) si entre validar y confirmar alguien tomó un documento
   *   o correo (el lote queda FAILED y no se guarda nada).
   */
  async confirm(batchId: string): Promise<ImportBatchSummary> {
    if (!(await this.repository.claimForConfirmation(batchId))) {
      throw await this.notConfirmable(batchId);
    }

    if (this.jobs.isEnabled()) {
      const summary = await this.getSummary(batchId);
      await this.enqueue(IMPORT_JOBS.CONFIRM, batchId);
      return summary;
    }
    await this.runInline(batchId, () => this.importAndInvite(batchId));
    return this.getSummary(batchId);
  }

  /**
   * Vuelve a encolar las invitaciones de un lote que fallaron o se perdieron.
   * @throws NotFoundException (404) si el lote no existe en este colegio.
   * @throws ConflictException (409) `IMPORT_NOT_RETRYABLE` si el lote no está IMPORTED.
   */
  async retryInvitations(batchId: string): Promise<RetryImportInvitationsResponse> {
    const batch = await this.repository.findById(batchId);
    if (!batch) throw batchNotFound();
    if (batch.status !== 'IMPORTED') {
      throw new ConflictException({
        code: ErrorCode.IMPORT_NOT_RETRYABLE,
        message: 'Las invitaciones se pueden reintentar cuando la carga termine de importarse.',
      });
    }
    return { requeued: await this.invitations.retry(batchId) };
  }

  /** Guarda el lote ya reclamado, avisa, audita y por último encola las invitaciones. */
  private async importAndInvite(batchId: string): Promise<void> {
    let outcome: ConfirmOutcome;
    try {
      outcome = await this.applyBatch(batchId);
    } catch (error) {
      if (error instanceof ImportConflictError || isUniqueViolation(error)) {
        await this.failByConflict(batchId);
        throw new ConflictException({
          code: ErrorCode.CONFLICT,
          // Sin listar documentos ni correos: son datos de menores y de otras cuentas.
          message:
            'Algunos documentos o correos de la carga ya están registrados desde que se validó el archivo. Vuelve a subir el archivo para validarlo de nuevo.',
        });
      }
      throw error;
    }

    await this.notifyFinished(batchId, outcome);
    await this.audit.log({
      action: 'IMPORT_CONFIRMED',
      entityType: 'import_batch',
      entityId: batchId,
      metadata: {
        createdCount: outcome.createdCount,
        updatedCount: outcome.updatedCount,
        unchangedCount: outcome.unchangedCount,
      },
    });
    await this.invitations.send(batchId, outcome.invitations);
    for (const email of outcome.reenrolledEmails) {
      await this.studentInvitations.sendReenrolled(email);
    }
  }

  /** Aviso in-app a quien subió el archivo; si falla no tumba la carga ya guardada. */
  private async notifyFinished(batchId: string, outcome: ConfirmOutcome): Promise<void> {
    try {
      const batch = await this.repository.findById(batchId);
      if (!batch) return;
      // El nombre del archivo lo pone la persona y puede no caber en el título.
      const room = NOTIFICATION_TITLE_MAX_LENGTH - 'Terminó la carga «»'.length;
      const name =
        batch.fileName.length > room ? `${batch.fileName.slice(0, room - 1)}…` : batch.fileName;
      await this.notifications.notify(batch.uploadedByUserId, {
        type: 'IMPORT_FINISHED',
        title: `Terminó la carga «${name}»`,
        body: importFinishedBody(
          outcome.createdCount,
          outcome.updatedCount,
          outcome.unchangedCount,
        ),
        link: `/admin/imports/${batchId}`,
        tenantId: RequestContext.getTenantOrThrow().id,
      });
    } catch {
      this.logger.error('No se pudo avisar que terminó una carga.');
    }
  }

  /** El error que corresponde cuando no se pudo reclamar el lote: no existe o no está VALID. */
  private async notConfirmable(batchId: string): Promise<Error> {
    const batch = await this.repository.findById(batchId);
    if (!batch) return batchNotFound();
    return new ConflictException({
      code: ErrorCode.IMPORT_NOT_CONFIRMABLE,
      message: notConfirmableMessage(batch.status),
    });
  }

  /** Verifica de nuevo y escribe todo el lote en una sola transacción. */
  private async applyBatch(batchId: string): Promise<ConfirmOutcome> {
    // Sin await dentro de la transacción: si el pool tiene una sola conexión, esperar
    // este UPDATE la dejaría bloqueada contra sí misma.
    const report = (progress: number) => {
      void this.repository
        .saveProgress(batchId, 'IMPORTING', progress)
        .catch(() => this.logger.error('No se pudo guardar el avance de una carga.'));
    };
    const { id: tenantId } = RequestContext.getTenantOrThrow();
    const userId = RequestContext.getUserOrThrow().id;
    const rows = await this.repository.findRows(batchId);

    const [documents, emails] = await Promise.all([
      this.identities.findTakenDocuments(uniqueNonEmpty(rows.map((r) => r.data.documentNumber))),
      this.identities.findTakenEmails(
        uniqueNonEmpty(rows.filter((r) => r.action === 'CREATE').map((r) => r.data.email)),
      ),
    ]);
    const conflicts = findConfirmConflicts(rows, documents, emails, tenantId);
    if (conflicts.length > 0) {
      // Solo la cantidad: nada de documentos ni correos en los logs (datos de menores).
      this.logger.warn(`Confirmación con ${conflicts.length} fila(s) en conflicto.`);
      throw new ImportConflictError();
    }

    return this.repository.transaction(async (tx) => {
      const creates = rows.filter((row) => row.action === 'CREATE');
      const releasedByDocument = new Map(
        documents.filter(isReleased).map((taken) => [taken.documentNumber, taken]),
      );
      const newRows = creates.filter((row) => !releasedByDocument.has(row.data.documentNumber));
      const createdUserIds = await this.createStudents(tx, newRows, (done) =>
        report(progressOf(done, rows.length, 99)),
      );
      // createStudents devuelve los ids en el orden de las filas.
      const invitations: InvitationToSend[] = createdUserIds.map((id, index) => ({
        userId: id,
        email: newRows[index].data.email,
        attempts: 1,
      }));
      const reenrolledEmails: string[] = [];
      for (const { data } of creates) {
        const taken = releasedByDocument.get(data.documentNumber);
        if (!taken) continue;
        await this.reenrollment.reenroll(tx, {
          data: toEnrollmentData(data),
          taken,
          source: 'IMPORT',
          changedByUserId: userId,
        });
        // Quien ya usaba su cuenta no necesita activarla, solo saber que ya puede entrar.
        if (taken.released.pendingActivation) {
          invitations.push({ userId: taken.userId, email: data.email, attempts: 1 });
        } else {
          reenrolledEmails.push(taken.released.accountEmail);
        }
      }
      await this.invitationRows.createPending(
        tx,
        batchId,
        invitations.map((invitation) => invitation.userId),
      );
      const updates = await this.updateStudents(
        tx,
        rows.filter((row) => row.action === 'UPDATE'),
        userId,
        (done) => report(progressOf(creates.length + done, rows.length, 99)),
      );
      const completed = await this.repository.completeBatch(
        tx,
        batchId,
        creates.length + updates.updatedCount + updates.unchangedCount,
        updates.unchangedCount,
        new Date(),
      );
      // Otro trabajo ya terminó este lote: se revierte todo lo que hizo este.
      if (!completed) throw new Error('El lote ya no estaba en IMPORTING.');
      return { invitations, reenrolledEmails, createdCount: creates.length, ...updates };
    });
  }

  /** Crea identidades en `public` y estudiantes del colegio, en bloques de 500. */
  private async createStudents(
    tx: ImportTransaction,
    rows: ConfirmRow[],
    onProgress: (done: number) => void,
  ): Promise<string[]> {
    const userIds: string[] = [];
    const now = new Date();
    for (const block of chunk(rows, CREATE_BLOCK_SIZE)) {
      const studentIds = block.map(() => randomUUID());
      const identities = await this.identityWriter.createManyStudentIdentities(
        tx,
        block.map(({ data }, index) => ({
          studentId: studentIds[index],
          email: data.email,
          documentTypeCode: data.documentTypeCode,
          documentNumber: data.documentNumber,
        })),
      );
      // El writer devuelve los userId en el mismo orden que recibió las filas.
      await this.repository.createStudents(
        tx,
        block.map(({ data }, index) =>
          toNewStudentData(
            data,
            { studentId: studentIds[index], userId: identities[index].userId },
            now,
          ),
        ),
      );
      userIds.push(...identities.map((identity) => identity.userId));
      onProgress(userIds.length);
    }
    return userIds;
  }

  /** Actualiza por documento solo a quienes tienen cambios reales y deja su historial. */
  private async updateStudents(
    tx: ImportTransaction,
    rows: ConfirmRow[],
    changedByUserId: string,
    onProgress: (done: number) => void,
  ): Promise<{ updatedCount: number; unchangedCount: number }> {
    const students = await this.repository.findStudentsByDocuments(
      tx,
      rows.map((row) => row.data.documentNumber),
    );
    const byDocument = new Map(students.map((student) => [student.documentNumber, student]));
    let updatedCount = 0;

    for (const [index, { data }] of rows.entries()) {
      if (index > 0 && index % CREATE_BLOCK_SIZE === 0) onProgress(index);

      const stored = byDocument.get(data.documentNumber);
      // Existía al verificar; si ya no está, alguien lo borró mientras confirmábamos.
      if (!stored) throw new ImportConflictError();

      const before = toComparableStudent(stored);
      const after = toUpdateData(data);
      // recordChanges compara y no escribe nada si no hay cambios; en ese caso
      // tampoco tocamos al estudiante (así updated_at y data_updated_at se quedan).
      const changes = await this.history.recordChanges(tx, {
        studentId: stored.id,
        before,
        after,
        fields: UPDATE_FIELDS,
        source: 'IMPORT',
        changedByUserId,
      });
      if (changes.length === 0) continue;
      await this.repository.updateStudent(tx, stored.id, after);
      updatedCount += 1;
    }
    return { updatedCount, unchangedCount: rows.length - updatedCount };
  }

  /** Marca el lote FAILED por choque; si eso también falla solo queda en el log, para no tapar el error original. */
  private async failByConflict(batchId: string): Promise<void> {
    try {
      await this.repository.markConflict(batchId, new Date());
    } catch {
      this.logger.error('No se pudo marcar una carga como fallida.');
    }
  }

  /** Revisa el tipo, lee el archivo y comprueba que use la plantilla oficial. */
  private async readUpload(file: UploadedImportFile): Promise<ReadResult> {
    const type = detectImportFileType(file.originalname, file.buffer);
    if (type === null) {
      throw badRequest(
        ErrorCode.FILE_TYPE_NOT_ALLOWED,
        'Solo se aceptan archivos .xlsx o .csv de verdad (no basta con cambiar la extensión).',
      );
    }
    const read = await this.readFile(type, file.buffer);

    const problems = assertTemplateHeaders(read.headers);
    if (problems.length > 0) {
      throw badRequest(
        ErrorCode.IMPORT_INVALID_TEMPLATE,
        'El archivo no usa la plantilla oficial. Descárgala y vuelve a intentarlo.',
        problems.map((message) => ({ field: 'encabezados', message })),
      );
    }
    return read;
  }

  /** Lee el archivo; si está dañado o mal formado, responde como plantilla inválida. */
  private async readFile(type: ImportFileType, buffer: Buffer): Promise<ReadResult> {
    try {
      return type === 'xlsx' ? await readXlsx(buffer) : readCsv(buffer);
    } catch {
      throw badRequest(
        ErrorCode.IMPORT_INVALID_TEMPLATE,
        'No pudimos leer el archivo. Revisa que no esté dañado y que use la plantilla oficial.',
      );
    }
  }

  /** Falla si no hay estudiantes o si hay más filas que el máximo, antes de validar nada. */
  private assertRowCount(count: number): void {
    if (count === 0) {
      throw badRequest(ErrorCode.VALIDATION_FAILED, 'El archivo no tiene estudiantes.');
    }
    const { maxRows } = loadImportsConfig();
    if (count > maxRows) {
      throw badRequest(
        ErrorCode.IMPORT_TOO_MANY_ROWS,
        `El archivo tiene ${count} estudiantes y el máximo por carga es ${maxRows}.`,
      );
    }
  }

  /**
   * Revisa todas las filas y arma el resultado del lote. La limpieza y las reglas de cada
   * fila van en bloques de 500 y entre uno y otro se cede el event loop, porque el worker
   * corre en el mismo proceso que atiende las peticiones. Los repetidos y la comparación
   * con la base necesitan el archivo completo.
   * @param read Archivo ya leído y con la plantilla correcta.
   * @param onProgress Guarda el avance; no se usa cuando se valida en la petición.
   */
  private async validateRows(
    read: ReadResult,
    onProgress?: (progress: number) => Promise<void>,
  ): Promise<ValidationResult> {
    const catalogs = await this.catalogs.getAll();
    const now = new Date();
    const prepared: PreparedRow[] = [];
    const rowErrors: ImportRowError[] = [];
    for (const block of chunk(read.rows, CREATE_BLOCK_SIZE)) {
      const rows = this.prepareRows(block, catalogs);
      prepared.push(...rows);
      rowErrors.push(
        ...rows.flatMap(({ row, rowNumber }) => validateRow(row, rowNumber, catalogs, now)),
      );
      await onProgress?.(progressOf(prepared.length, read.rows.length, 80));
      await yieldToEventLoop();
    }

    const duplicates = findDuplicatesInFile(this.toIdentityRows(prepared));
    const database = await this.compareWithDatabase(prepared);
    await onProgress?.(90);

    const errors = sortErrors([...rowErrors, ...duplicates, ...database.errors]);
    const finishedAt = new Date();
    if (errors.length > 0) return { status: 'INVALID', errors, finishedAt };
    const rows = this.toImportRows(prepared, database.actions);
    return {
      status: 'VALID',
      rows,
      newCount: rows.filter((row) => row.action === 'CREATE').length,
      updateCount: rows.filter((row) => row.action === 'UPDATE').length,
      finishedAt,
    };
  }

  /** Limpia cada fila y le resuelve los ids del catálogo. */
  private prepareRows(rows: ReadResult['rows'], catalogs: CatalogsResponse): PreparedRow[] {
    return rows.map(({ rowNumber, values }) => ({
      rowNumber,
      row: resolveCatalogIds(normalizeRow(values), catalogs),
    }));
  }

  /** Compara el archivo con la base: una sola consulta de documentos y una de correos. */
  private async compareWithDatabase(prepared: PreparedRow[]) {
    const identityRows = this.toIdentityRows(prepared);
    const [documents, emails] = await Promise.all([
      this.identities.findTakenDocuments(uniqueNonEmpty(identityRows.map((r) => r.documentNumber))),
      this.identities.findTakenEmails(uniqueNonEmpty(identityRows.map((r) => r.email))),
    ]);
    const tenantId = RequestContext.getTenantOrThrow().id;
    return classifyRowsAgainstDatabase(identityRows, documents, emails, tenantId);
  }

  /** Los datos mínimos de cada fila para buscar repetidos. */
  private toIdentityRows(prepared: PreparedRow[]) {
    return prepared.map(({ rowNumber, row }) => ({
      rowNumber,
      documentNumber: row.documentNumber,
      documentTypeCode: row.documentTypeCode,
      birthDate: row.birthDate,
      email: row.email,
    }));
  }

  /** Filas válidas listas para `import_rows`, cada una con su acción. */
  private toImportRows(
    prepared: PreparedRow[],
    actions: Map<number, ImportRowAction>,
  ): NewImportRow[] {
    return prepared.map(({ rowNumber, row }) => {
      const action = actions.get(rowNumber);
      // Sin errores, classifyRowsAgainstDatabase deja una acción para cada fila.
      if (!action) throw new Error(`La fila ${rowNumber} quedó sin acción.`);
      return { rowNumber, action, data: toRowData(row) };
    });
  }
}
