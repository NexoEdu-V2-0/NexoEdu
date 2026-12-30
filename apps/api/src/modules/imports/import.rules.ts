import {
  IMPORT_COLUMNS,
  ImportRowAction,
  ImportRowErrorCode,
  type CatalogsResponse,
  type ImportRowError,
} from '@nexoedu/shared';
import { formatPersonName, PERSON_NAME_PATTERN } from '../../common/utils/format-name';
import { normalizeEmail } from '../../common/utils/normalize-email';
import type { XlsxCell } from '../../common/utils/xlsx-sheet';
// Es una función pura, así que la reusamos desde aquí: así el formulario de
// alta y la carga masiva aceptan exactamente a los mismos estudiantes.
import { findStudentCreationErrors } from '../students/student-creation.rules';
import {
  ACTIVE_ELSEWHERE_MESSAGE,
  DATA_MISMATCH_MESSAGE,
  isReleased,
  isSamePerson,
  type TakenDocument,
} from '../students/student-reenrollment.rules';

/**
 * Fila del archivo ya limpia (sin espacios, mayúsculas donde toca) y lista
 * para validar. Los nombres de campo coinciden con el modelo `Student` del
 * tenant para que HU-38 inserte sin volver a resolver nada.
 */
export interface NormalizedImportRow {
  documentTypeCode: string;
  documentNumber: string;
  firstNames: string;
  lastNames: string;
  /** `YYYY-MM-DD` tal como vino; `validateRow` revisa que sea una fecha real. */
  birthDate: string;
  genderCode: string;
  email: string;
  phone: string | null;
  address: string | null;
  /** Nombre escrito en el archivo (la plantilla usa nombres, no ids). */
  localityName: string;
  neighborhoodName: string;
  /** Ids del catálogo. Son null hasta que se llama a {@link resolveCatalogIds}. */
  localityId: number | null;
  neighborhoodId: number | null;
  gradeCode: string;
  groupName: string | null;
  readyToGraduate: boolean;
  /** Texto que no era SI ni NO (null si estaba bien), para que `validateRow` lo reporte. */
  invalidReadyToGraduate: string | null;
}

/** Correo que ya usa una cuenta del sistema. */
export interface TakenEmail {
  email: string;
  userId: string;
}

/** Los datos mínimos de una fila para buscar repetidos. */
export interface IdentityRow {
  rowNumber: number;
  documentNumber: string;
  /** Con estos dos se comprueba que un documento retirado sea de la misma persona. */
  documentTypeCode: string;
  birthDate: string;
  email: string;
}

/** Resultado de comparar el archivo contra la base de datos. */
export interface DatabaseClassification {
  errors: ImportRowError[];
  /** Acción de cada fila sin error de documento, por número de fila. */
  actions: Map<number, ImportRowAction>;
}

const EXPECTED_HEADERS = IMPORT_COLUMNS.map((column) => column.header);

/** Encabezado de la plantilla para un campo (`documentNumber` → `numero_documento`). */
function headerOf(key: string): string {
  return IMPORT_COLUMNS.find((column) => column.key === key)?.header ?? key;
}

/** Arma un error de una fila en la columna de ese campo. */
function rowError(
  rowNumber: number,
  key: string,
  code: ImportRowErrorCode,
  message: string,
): ImportRowError {
  return { rowNumber, column: headerOf(key), code, message };
}

/** Texto para comparar sin importar mayúsculas, tildes ni espacios de más. */
function comparable(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Revisa que los encabezados del archivo sean los de la plantilla, en el mismo orden.
 * @param headers Encabezados leídos de la primera fila.
 * @returns Lista de problemas en español; vacía si el archivo usa la plantilla.
 */
export function assertTemplateHeaders(headers: string[]): string[] {
  const problems: string[] = [];
  const found = headers.map(comparable);
  const missing = EXPECTED_HEADERS.filter((header) => !found.includes(header));
  if (missing.length > 0) {
    problems.push(`Faltan las columnas: ${missing.join(', ')}.`);
  }
  const unknown = headers.filter((header) => !EXPECTED_HEADERS.includes(comparable(header)));
  if (unknown.length > 0) {
    problems.push(`Hay columnas que no son de la plantilla: ${unknown.join(', ')}.`);
  }
  // Solo hablamos del orden cuando están todas y ninguna sobra.
  if (problems.length === 0 && found.join('|') !== EXPECTED_HEADERS.join('|')) {
    problems.push('Las columnas no están en el orden de la plantilla.');
  }
  return problems;
}

/** Texto limpio de una celda; vacío si no viene la columna. */
function cell(values: Record<string, string>, key: string): string {
  return (values[headerOf(key)] ?? '').trim();
}

/** Texto limpio o null si la celda está vacía (campos opcionales). */
function optionalCell(values: Record<string, string>, key: string): string | null {
  const text = cell(values, key);
  return text === '' ? null : text;
}

/**
 * Convierte la celda `por_graduarse` (SI, NO o vacío).
 * @returns El valor y, si el texto no era válido, ese texto para reportarlo.
 */
function parseReadyToGraduate(text: string): { value: boolean; invalid: string | null } {
  const upper = comparable(text).toUpperCase();
  if (upper === 'SI') return { value: true, invalid: null };
  if (upper === 'NO' || upper === '') return { value: false, invalid: null };
  return { value: false, invalid: text };
}

/**
 * Limpia una fila leída del archivo: recorta espacios, pone el documento sin
 * puntos ni guiones y en mayúsculas, el correo en minúsculas, etc.
 * No valida nada: eso es trabajo de {@link validateRow}.
 *
 * @param values Celdas de la fila, por encabezado de la plantilla.
 * @returns La fila normalizada (los ids del catálogo quedan en null).
 */
export function normalizeRow(values: Record<string, string>): NormalizedImportRow {
  const graduate = parseReadyToGraduate(cell(values, 'readyToGraduate'));
  return {
    documentTypeCode: cell(values, 'documentType').toUpperCase(),
    documentNumber: cell(values, 'documentNumber')
      .toUpperCase()
      .replace(/[.\s-]/g, ''),
    firstNames: formatPersonName(cell(values, 'firstNames')),
    lastNames: formatPersonName(cell(values, 'lastNames')),
    birthDate: cell(values, 'birthDate'),
    genderCode: cell(values, 'gender').toUpperCase(),
    email: normalizeEmail(cell(values, 'email')),
    phone: optionalCell(values, 'phone'),
    address: optionalCell(values, 'address'),
    localityName: cell(values, 'locality'),
    neighborhoodName: cell(values, 'neighborhood'),
    localityId: null,
    neighborhoodId: null,
    gradeCode: cell(values, 'grade'),
    groupName: optionalCell(values, 'group'),
    readyToGraduate: graduate.value,
    invalidReadyToGraduate: graduate.invalid,
  };
}

/** Busca un código del catálogo sin importar mayúsculas ni tildes. */
function findByCode<T extends { code: string }>(items: T[], code: string): T | undefined {
  return items.find((item) => comparable(item.code) === comparable(code));
}

/** Busca la localidad por nombre, sin importar mayúsculas ni tildes. */
function findLocality(catalogs: CatalogsResponse, name: string) {
  return catalogs.localities.find((item) => comparable(item.name) === comparable(name));
}

/**
 * Busca el barrio por nombre. Si la localidad existe, prefiere el barrio de
 * esa localidad (los 187 nombres son únicos, pero así es más seguro).
 */
function findNeighborhood(catalogs: CatalogsResponse, name: string, localityId?: number) {
  const matches = catalogs.neighborhoods.filter(
    (item) => comparable(item.name) === comparable(name),
  );
  return matches.find((item) => item.localityId === localityId) ?? matches[0];
}

/**
 * Completa los ids del catálogo y deja los códigos como están escritos en el
 * catálogo. Lo que no se encuentre se queda como venía (`validateRow` lo reporta).
 *
 * @param row Fila normalizada.
 * @param catalogs Catálogos activos.
 * @returns Una copia de la fila con `localityId` y `neighborhoodId`.
 */
export function resolveCatalogIds(
  row: NormalizedImportRow,
  catalogs: CatalogsResponse,
): NormalizedImportRow {
  const locality = findLocality(catalogs, row.localityName);
  const neighborhood = findNeighborhood(catalogs, row.neighborhoodName, locality?.id);
  return {
    ...row,
    documentTypeCode:
      findByCode(catalogs.documentTypes, row.documentTypeCode)?.code ?? row.documentTypeCode,
    genderCode: findByCode(catalogs.genders, row.genderCode)?.code ?? row.genderCode,
    gradeCode: findByCode(catalogs.grades, row.gradeCode)?.code ?? row.gradeCode,
    localityId: locality?.id ?? null,
    neighborhoodId: neighborhood?.id ?? null,
  };
}

/** Es una fecha `YYYY-MM-DD` que existe en el calendario (no 2010-02-31). */
function isRealDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

/** Errores de campos obligatorios vacíos. */
function findRequiredErrors(row: NormalizedImportRow, rowNumber: number): ImportRowError[] {
  const requiredValues: [string, string][] = [
    ['documentType', row.documentTypeCode],
    ['documentNumber', row.documentNumber],
    ['firstNames', row.firstNames],
    ['lastNames', row.lastNames],
    ['birthDate', row.birthDate],
    ['gender', row.genderCode],
    ['email', row.email],
    ['locality', row.localityName],
    ['neighborhood', row.neighborhoodName],
    ['grade', row.gradeCode],
  ];
  return requiredValues
    .filter(([, value]) => value === '')
    .map(([key]) =>
      rowError(
        rowNumber,
        key,
        ImportRowErrorCode.REQUIRED,
        `La columna ${headerOf(key)} es obligatoria y está vacía.`,
      ),
    );
}

/** Errores de formato de los campos que traen texto. */
function findFormatErrors(row: NormalizedImportRow, rowNumber: number): ImportRowError[] {
  const errors: ImportRowError[] = [];
  const invalid = (key: string, message: string) =>
    errors.push(rowError(rowNumber, key, ImportRowErrorCode.INVALID_FORMAT, message));

  for (const key of ['firstNames', 'lastNames'] as const) {
    if (row[key] !== '' && !PERSON_NAME_PATTERN.test(row[key])) {
      invalid(
        key,
        `La columna ${headerOf(key)} solo puede tener letras, espacios, apóstrofos y guiones.`,
      );
    }
  }
  if (row.documentNumber !== '' && !/^[A-Z0-9]{3,20}$/.test(row.documentNumber)) {
    invalid(
      'documentNumber',
      'El número de documento debe tener entre 3 y 20 caracteres, solo letras y números.',
    );
  }
  if (row.email !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
    invalid('email', 'El correo no tiene un formato válido.');
  }
  if (row.birthDate !== '' && !isRealDate(row.birthDate)) {
    invalid('birthDate', 'La fecha de nacimiento debe ser una fecha real con formato AAAA-MM-DD.');
  }
  if (row.phone !== null && !/^\d{7,15}$/.test(row.phone)) {
    invalid('phone', 'El teléfono debe tener entre 7 y 15 dígitos, sin espacios ni símbolos.');
  }
  if (row.invalidReadyToGraduate !== null) {
    invalid('readyToGraduate', 'El valor de por_graduarse debe ser SI o NO.');
  }
  return errors;
}

/** Errores de códigos y nombres que no existen en el catálogo, y de barrio fuera de su localidad. */
function findCatalogErrors(
  row: NormalizedImportRow,
  rowNumber: number,
  catalogs: CatalogsResponse,
): ImportRowError[] {
  const errors: ImportRowError[] = [];
  const notFound = (key: string, message: string) =>
    errors.push(rowError(rowNumber, key, ImportRowErrorCode.NOT_IN_CATALOG, message));

  if (row.documentTypeCode !== '' && !findByCode(catalogs.documentTypes, row.documentTypeCode)) {
    notFound('documentType', `El tipo de documento "${row.documentTypeCode}" no existe.`);
  }
  if (row.genderCode !== '' && !findByCode(catalogs.genders, row.genderCode)) {
    notFound('gender', `El género "${row.genderCode}" no existe.`);
  }
  if (row.gradeCode !== '' && !findByCode(catalogs.grades, row.gradeCode)) {
    notFound('grade', `El grado "${row.gradeCode}" no existe.`);
  }

  const locality = row.localityName === '' ? undefined : findLocality(catalogs, row.localityName);
  if (row.localityName !== '' && !locality) {
    notFound('locality', `La localidad "${row.localityName}" no existe.`);
  }

  const neighborhood =
    row.neighborhoodName === ''
      ? undefined
      : findNeighborhood(catalogs, row.neighborhoodName, locality?.id);
  if (row.neighborhoodName !== '' && !neighborhood) {
    notFound('neighborhood', `El barrio "${row.neighborhoodName}" no existe.`);
  } else if (neighborhood && locality && neighborhood.localityId !== locality.id) {
    // Pasa mucho en los Excel: el barrio existe, pero lo pusieron en otra localidad.
    errors.push(
      rowError(
        rowNumber,
        'neighborhood',
        ImportRowErrorCode.NEIGHBORHOOD_NOT_IN_LOCALITY,
        `El barrio "${neighborhood.name}" no pertenece a la localidad "${locality.name}".`,
      ),
    );
  }
  return errors;
}

/** Errores de edad y de "por graduarse", con la misma regla del formulario de alta. */
function findStudentRuleErrors(
  row: NormalizedImportRow,
  rowNumber: number,
  today: Date,
): ImportRowError[] {
  // Si la fecha no es válida ya se reportó como formato; usamos una fecha
  // cualquiera dentro del rango para que solo se evalúe lo del grado.
  const birthDate = isRealDate(row.birthDate) ? row.birthDate : '2010-01-01';
  const found = findStudentCreationErrors(
    { birthDate, gradeCode: row.gradeCode, readyToGraduate: row.readyToGraduate },
    today,
  );
  const errors: ImportRowError[] = [];
  for (const item of found) {
    if (item.field === 'birthDate' && isRealDate(row.birthDate)) {
      errors.push(rowError(rowNumber, 'birthDate', ImportRowErrorCode.INVALID_AGE, item.message));
    }
    if (item.field === 'readyToGraduate') {
      errors.push(
        rowError(
          rowNumber,
          'readyToGraduate',
          ImportRowErrorCode.GRADUATION_ONLY_GRADE_11,
          'por_graduarse solo se puede marcar SI en grado 11.',
        ),
      );
    }
  }
  return errors;
}

/**
 * Valida una fila completa y devuelve TODOS sus errores (no solo el primero),
 * para que el administrador corrija todo de una vez.
 *
 * @param row Fila normalizada con {@link normalizeRow}.
 * @param rowNumber Fila del archivo (el encabezado es la 1).
 * @param catalogs Catálogos activos.
 * @param today Instante actual; la edad se calcula con la fecha de Bogotá.
 * @returns Los errores de la fila; vacío si es válida.
 */
export function validateRow(
  row: NormalizedImportRow,
  rowNumber: number,
  catalogs: CatalogsResponse,
  today: Date,
): ImportRowError[] {
  return [
    ...findRequiredErrors(row, rowNumber),
    ...findFormatErrors(row, rowNumber),
    ...findCatalogErrors(row, rowNumber, catalogs),
    ...findStudentRuleErrors(row, rowNumber, today),
  ];
}

/** Busca los valores repetidos de un campo y reporta cada repetición después de la primera. */
function findRepeated(
  rows: IdentityRow[],
  field: 'documentNumber' | 'email',
  label: string,
): ImportRowError[] {
  const errors: ImportRowError[] = [];
  const firstRowByValue = new Map<string, number>();
  for (const row of rows) {
    const value = row[field];
    if (value === '') continue;
    const firstRow = firstRowByValue.get(value);
    if (firstRow === undefined) {
      firstRowByValue.set(value, row.rowNumber);
      continue;
    }
    errors.push(
      rowError(
        row.rowNumber,
        field,
        ImportRowErrorCode.DUPLICATE_IN_FILE,
        // Sin el valor en el mensaje: import_errors no se borra y son datos de
        // menores (Ley 1581). Con la fila y la columna el admin lo encuentra.
        `${label} está repetido: ya aparece en la fila ${firstRow}.`,
      ),
    );
  }
  return errors;
}

/**
 * Encuentra documentos y correos repetidos dentro del mismo archivo.
 * @param rows Filas con su número, documento y correo (ya normalizados).
 * @returns Un error por cada aparición después de la primera.
 */
export function findDuplicatesInFile(rows: IdentityRow[]): ImportRowError[] {
  return [
    ...findRepeated(rows, 'documentNumber', 'El documento'),
    ...findRepeated(rows, 'email', 'El correo'),
  ];
}

function emailTakenError(rowNumber: number): ImportRowError {
  return rowError(
    rowNumber,
    'email',
    ImportRowErrorCode.EMAIL_TAKEN,
    'El correo ya lo usa otra cuenta.',
  );
}

/**
 * Compara el archivo con lo que ya hay en la base y decide la acción de cada fila.
 * - Documento de este colegio: se actualiza (ADR 0014). Su correo solo es
 *   error si lo usa la cuenta de otra persona.
 * - Documento de un retirado (de otro colegio o de este): se matricula con su misma
 *   cuenta, si el tipo de documento y la fecha de nacimiento coinciden (ADR 0017).
 * - Documento de alguien activo en otro colegio: error.
 * - Documento nuevo: se crea, y su correo no puede estar usado por nadie.
 *
 * @param rows Filas con su número, documento y correo (ya normalizados).
 * @param takenDocuments Documentos del archivo que ya existen, con su colegio y su cuenta.
 * @param takenEmails Correos del archivo que ya usa una cuenta, con el dueño de cada uno.
 * @param currentTenantId Colegio que sube el archivo.
 * @returns Los errores y la acción (CREATE o UPDATE) de cada fila sin error de documento.
 */
export function classifyRowsAgainstDatabase(
  rows: IdentityRow[],
  takenDocuments: TakenDocument[],
  takenEmails: TakenEmail[],
  currentTenantId: string,
): DatabaseClassification {
  const documents = new Map(takenDocuments.map((item) => [item.documentNumber, item]));
  const userByEmail = new Map(takenEmails.map((item) => [normalizeEmail(item.email), item.userId]));
  const errors: ImportRowError[] = [];
  const actions = new Map<number, ImportRowAction>();

  for (const row of rows) {
    const taken = documents.get(row.documentNumber);
    const emailOwner = userByEmail.get(normalizeEmail(row.email));

    if (taken === undefined) {
      actions.set(row.rowNumber, ImportRowAction.CREATE);
      if (emailOwner !== undefined) {
        errors.push(emailTakenError(row.rowNumber));
      }
      continue;
    }

    if (isReleased(taken)) {
      if (!isSamePerson(taken.released, row)) {
        errors.push(
          rowError(
            row.rowNumber,
            'documentNumber',
            ImportRowErrorCode.STUDENT_DATA_MISMATCH,
            DATA_MISMATCH_MESSAGE,
          ),
        );
        continue;
      }
      if (emailOwner !== undefined && emailOwner !== taken.userId) {
        errors.push(emailTakenError(row.rowNumber));
      }
      actions.set(row.rowNumber, ImportRowAction.CREATE);
      continue;
    }

    if (taken.tenantId !== currentTenantId) {
      errors.push(
        rowError(
          row.rowNumber,
          'documentNumber',
          ImportRowErrorCode.DOCUMENT_IN_OTHER_SCHOOL,
          ACTIVE_ELSEWHERE_MESSAGE,
        ),
      );
      continue;
    }

    // Ojo: en una actualización el estudiante puede conservar su propio correo
    // (ADR 0014). Solo es error si ese correo ya es de otra cuenta, porque dos
    // cuentas no pueden compartirlo. HU-38 lo vuelve a verificar al confirmar.
    if (emailOwner !== undefined && emailOwner !== taken.userId) {
      errors.push(emailTakenError(row.rowNumber));
    }
    actions.set(row.rowNumber, ImportRowAction.UPDATE);
  }
  return { errors, actions };
}

/**
 * Arma las filas del reporte `errors.xlsx`, en el orden de `IMPORT_ERRORS_CSV_HEADERS`.
 * @param errors Errores del lote.
 * @returns Una fila por error; el número de fila va como número para poder ordenar en Excel.
 */
export function buildErrorsRows(errors: ImportRowError[]): XlsxCell[][] {
  return errors.map((error) => [error.rowNumber, error.column ?? '', error.code, error.message]);
}
