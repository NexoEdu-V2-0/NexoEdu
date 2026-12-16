import { createHash } from 'node:crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ErrorCode,
  type CatalogsResponse,
  type ImportBatchDetail,
  type ImportBatchSummary,
  type ImportRowAction,
  type ImportRowError,
  type ImportTemplateFormat,
  type PageResult,
} from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { loadImportsConfig } from '../../config/env';
import { CatalogService } from '../../core/catalogs/catalog.service';
import { StudentIdentityService } from '../students/student-identity.service';
import {
  assertTemplateHeaders,
  buildErrorsCsv,
  classifyRowsAgainstDatabase,
  findDuplicatesInFile,
  normalizeRow,
  resolveCatalogIds,
  validateRow,
  type NormalizedImportRow,
} from './import.rules';
import { toBatchDetail, toBatchSummary, toRowErrors } from './imports.mapper';
import { ImportsRepository, type NewImportRow } from './imports.repository';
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
export interface ErrorsCsvFile {
  content: string;
  fileName: string;
}

/** Fila ya normalizada, con su número de fila en el archivo. */
interface PreparedRow {
  rowNumber: number;
  row: NormalizedImportRow;
}

/** Marca de orden de bytes UTF-8: sin ella Excel muestra mal las tildes de un CSV. */
const UTF8_BOM = '\uFEFF';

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

/** Carga masiva de estudiantes: plantilla (HU-36) y validación previa (HU-37). */
@Injectable()
export class ImportsService {
  constructor(
    private readonly catalogs: CatalogService,
    private readonly identities: StudentIdentityService,
    private readonly repository: ImportsRepository,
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
   * Valida el archivo completo y deja un lote VALID o INVALID. Todo o nada
   * (ADR 0004): si una sola fila falla no se guarda ninguna fila.
   * @param file Archivo en memoria (nunca se escribe en disco).
   * @returns El lote con sus errores por fila (vacío si es VALID).
   * @throws BadRequestException (400) `FILE_TYPE_NOT_ALLOWED`, `IMPORT_INVALID_TEMPLATE`,
   *   `IMPORT_TOO_MANY_ROWS` o `VALIDATION_FAILED` si no trae estudiantes.
   */
  async validateUpload(file: UploadedImportFile): Promise<ImportBatchDetail> {
    const read = await this.readUpload(file);
    this.assertRowCount(read.rows.length);

    const catalogs = await this.catalogs.getAll();
    const prepared = this.prepareRows(read, catalogs);
    const fileErrors = this.findRowErrors(prepared, catalogs);
    const database = await this.compareWithDatabase(prepared);
    const errors = sortErrors([...fileErrors, ...database.errors]);

    const batch = {
      fileName: file.originalname,
      fileSha256: sha256Of(file.buffer),
      totalRows: prepared.length,
      uploadedByUserId: RequestContext.getUserOrThrow().id,
      finishedAt: new Date(),
    };
    if (errors.length > 0) {
      const saved = await this.repository.createInvalidBatch(batch, errors);
      return toBatchDetail(saved, errors);
    }
    const rows = this.toImportRows(prepared, database.actions);
    const counts = {
      newCount: rows.filter((row) => row.action === 'CREATE').length,
      updateCount: rows.filter((row) => row.action === 'UPDATE').length,
    };
    const saved = await this.repository.createValidBatch({ ...batch, ...counts }, rows);
    return toBatchDetail(saved, []);
  }

  /**
   * Historial de cargas del colegio, de la más reciente a la más antigua.
   * @param query Página y tamaño de página.
   */
  async list(query: { page: number; pageSize: number }): Promise<PageResult<ImportBatchSummary>> {
    const { items, total } = await this.repository.findPage(query.page, query.pageSize);
    return { items: items.map(toBatchSummary), total, page: query.page, pageSize: query.pageSize };
  }

  /**
   * Un lote con sus errores.
   * @throws NotFoundException (404) si no existe en este colegio. El schema del
   *   colegio ya aísla los datos, así que un lote de otro colegio tampoco se ve.
   */
  async getDetail(id: string): Promise<ImportBatchDetail> {
    const batch = await this.repository.findById(id);
    if (!batch) throw batchNotFound();
    return toBatchDetail(batch, await this.repository.findErrors(id));
  }

  /**
   * Reporte de errores de un lote en CSV.
   * @throws NotFoundException (404) si el lote no existe en este colegio.
   */
  async getErrorsCsv(id: string): Promise<ErrorsCsvFile> {
    const batch = await this.repository.findById(id);
    if (!batch) throw batchNotFound();
    const errors = toRowErrors(await this.repository.findErrors(id));
    return {
      content: UTF8_BOM + buildErrorsCsv(errors),
      fileName: `errores-carga-${id.slice(0, 8)}.csv`,
    };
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

  /** Limpia cada fila y le resuelve los ids del catálogo. */
  private prepareRows(read: ReadResult, catalogs: CatalogsResponse): PreparedRow[] {
    return read.rows.map(({ rowNumber, values }) => ({
      rowNumber,
      row: resolveCatalogIds(normalizeRow(values), catalogs),
    }));
  }

  /** Errores que se ven solo con el archivo: fila por fila y repetidos entre filas. */
  private findRowErrors(prepared: PreparedRow[], catalogs: CatalogsResponse): ImportRowError[] {
    const now = new Date();
    return [
      ...prepared.flatMap(({ row, rowNumber }) => validateRow(row, rowNumber, catalogs, now)),
      ...findDuplicatesInFile(this.toIdentityRows(prepared)),
    ];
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
