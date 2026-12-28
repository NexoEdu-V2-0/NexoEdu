import { ImportRowAction, ImportStatus, type CreateStudentRequest } from '@nexoedu/shared';
import { normalizeEmail } from '../../common/utils/normalize-email';
import {
  isReleased,
  isSamePerson,
  type TakenDocument,
} from '../students/student-reenrollment.rules';
import type { NormalizedImportRow, TakenEmail } from './import.rules';

/**
 * Fila de `import_rows` tal como se guardó al validar: la fila normalizada sin
 * el campo auxiliar de validación (en un lote VALID siempre es null).
 */
export type ImportRowData = Omit<NormalizedImportRow, 'invalidReadyToGraduate'>;

/** Fila guardada de un lote VALID, lista para confirmarse. */
export interface ConfirmRow {
  rowNumber: number;
  action: ImportRowAction;
  data: ImportRowData;
}

/** Datos de un estudiante que una carga puede actualizar. */
export interface StudentUpdateData {
  firstNames: string;
  lastNames: string;
  /** `YYYY-MM-DD`, igual que en el archivo. */
  birthDate: string;
  genderCode: string;
  phone: string | null;
  address: string | null;
  localityId: number;
  neighborhoodId: number;
  gradeCode: string;
  groupName: string | null;
  readyToGraduate: boolean;
}

/** Datos para insertar un estudiante nuevo del colegio. */
export interface NewStudentData extends Omit<StudentUpdateData, 'birthDate'> {
  id: string;
  userId: string;
  documentTypeCode: string;
  documentNumber: string;
  birthDate: Date;
  email: string;
  dataUpdatedAt: Date;
}

/**
 * Campos que una carga puede cambiar en un estudiante que ya existe, en el orden
 * en que se comparan. Faltan a propósito el correo (es el login de la cuenta) y el
 * documento (es la llave con la que se encuentra al estudiante).
 */
export const UPDATE_FIELDS = [
  'firstNames',
  'lastNames',
  'birthDate',
  'genderCode',
  'phone',
  'address',
  'localityId',
  'neighborhoodId',
  'gradeCode',
  'groupName',
  'readyToGraduate',
] as const satisfies readonly (keyof StudentUpdateData)[];

/** Cuántas filas nuevas se insertan por consulta: un bloque de 500 evita sentencias gigantes. */
export const CREATE_BLOCK_SIZE = 500;

/**
 * Porcentaje de avance, sin pasar de `max`: el 100 solo se pone cuando el lote queda
 * guardado.
 * @param done Filas procesadas.
 * @param total Filas del lote (mayor que 0).
 * @param max Valor que corresponde cuando `done` llega a `total`.
 */
export function progressOf(done: number, total: number, max: number): number {
  return Math.floor((Math.min(done, total) / total) * max);
}

/**
 * Parte una lista en bloques del tamaño indicado, conservando el orden.
 * @param items Elementos a repartir.
 * @param size Tamaño máximo de cada bloque (mayor que 0).
 * @returns Los bloques; [] si no hay elementos.
 */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const blocks: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    blocks.push(items.slice(start, start + size));
  }
  return blocks;
}

/**
 * Vuelve a comprobar, justo antes de escribir, lo que se comprobó al validar el
 * archivo: entre una cosa y la otra alguien pudo crear un estudiante.
 * - CREATE falla si su documento ya está activo en algún colegio o su correo es de otra cuenta.
 *   Si es de un retirado se puede matricular, siempre que sea la misma persona.
 * - UPDATE falla si su documento ya no está en este colegio o lo retiraron mientras tanto.
 *
 * @param rows Filas del lote.
 * @param takenDocuments Documentos de las filas que hoy existen, con su colegio.
 * @param takenEmails Correos de las filas que hoy usa una cuenta.
 * @param currentTenantId Colegio que confirma la carga.
 * @returns Los números de fila con conflicto; [] si se puede escribir.
 */
export function findConfirmConflicts(
  rows: readonly ConfirmRow[],
  takenDocuments: readonly TakenDocument[],
  takenEmails: readonly TakenEmail[],
  currentTenantId: string,
): number[] {
  const documents = new Map(takenDocuments.map((item) => [item.documentNumber, item]));
  const emails = new Map(takenEmails.map((item) => [normalizeEmail(item.email), item.userId]));
  const conflicts: number[] = [];

  for (const { rowNumber, action, data } of rows) {
    const taken = documents.get(data.documentNumber);
    if (action === ImportRowAction.CREATE) {
      const emailOwner = emails.get(normalizeEmail(data.email));
      const canEnroll =
        taken === undefined || (isReleased(taken) && isSamePerson(taken.released, data));
      // Un retirado puede conservar su propio correo; uno nuevo no puede usar el de nadie.
      if (!canEnroll || (emailOwner !== undefined && emailOwner !== taken?.userId)) {
        conflicts.push(rowNumber);
      }
    } else if (taken === undefined || isReleased(taken) || taken.tenantId !== currentTenantId) {
      conflicts.push(rowNumber);
    }
  }
  return conflicts;
}

/**
 * Datos que se actualizan en un estudiante que ya existe: todo lo de la fila
 * menos el correo, el tipo de documento y el documento.
 * @param data Fila guardada del lote.
 * @throws Error si la fila no trae localidad o barrio (un lote VALID siempre los trae).
 */
export function toUpdateData(data: ImportRowData): StudentUpdateData {
  const { localityId, neighborhoodId } = data;
  if (localityId === null || neighborhoodId === null) {
    throw new Error('Una fila sin localidad o barrio llegó a la confirmación.');
  }
  return {
    firstNames: data.firstNames,
    lastNames: data.lastNames,
    birthDate: data.birthDate,
    genderCode: data.genderCode,
    phone: data.phone,
    address: data.address,
    localityId,
    neighborhoodId,
    gradeCode: data.gradeCode,
    groupName: data.groupName,
    readyToGraduate: data.readyToGraduate,
  };
}

/**
 * Los datos de la fila como los espera un alta normal, para matricular a un retirado.
 * @param data Fila guardada del lote.
 */
export function toEnrollmentData(data: ImportRowData): CreateStudentRequest {
  return {
    ...toUpdateData(data),
    documentTypeCode: data.documentTypeCode,
    documentNumber: data.documentNumber,
    email: data.email,
  };
}

/**
 * Arma los datos de un estudiante nuevo con los ids ya reservados.
 * @param data Fila guardada del lote.
 * @param ids UUID del estudiante y de su cuenta en `public`.
 * @param now Fecha de la carga: es la primera vez que se confirman sus datos.
 */
export function toNewStudentData(
  data: ImportRowData,
  ids: { studentId: string; userId: string },
  now: Date,
): NewStudentData {
  return {
    ...toUpdateData(data),
    id: ids.studentId,
    userId: ids.userId,
    documentTypeCode: data.documentTypeCode,
    documentNumber: data.documentNumber,
    email: data.email,
    // Igual que el alta individual: 'YYYY-MM-DD' se guarda como fecha en UTC.
    birthDate: new Date(data.birthDate),
    dataUpdatedAt: now,
  };
}

/** Los campos actualizables de un estudiante como salen de la base (fecha como Date). */
export type StoredStudentFields = Omit<StudentUpdateData, 'birthDate'> & { birthDate: Date };

/**
 * Pasa un estudiante de la base al mismo formato que las filas del archivo
 * (fecha `YYYY-MM-DD`) para que el historial compare valores del mismo tipo.
 */
export function toComparableStudent(stored: StoredStudentFields): StudentUpdateData {
  return { ...stored, birthDate: stored.birthDate.toISOString().slice(0, 10) };
}

/**
 * Mensaje en español para un lote que no se puede confirmar, según su estado.
 * @param status Estado actual del lote.
 */
export function notConfirmableMessage(status: ImportStatus): string {
  switch (status) {
    case ImportStatus.IMPORTED:
      return 'Esta carga ya se importó.';
    case ImportStatus.INVALID:
      return 'Esta carga tiene errores y no se puede confirmar. Corrige el archivo y vuelve a subirlo.';
    case ImportStatus.IMPORTING:
      return 'Esta carga se está importando en este momento.';
    case ImportStatus.FAILED:
      return 'Esta carga falló y no se puede confirmar de nuevo. Vuelve a subir el archivo.';
    default:
      return 'Esta carga no se puede confirmar en este momento.';
  }
}

/**
 * Indica si un error es de una llave única de PostgreSQL (documento o correo
 * tomado por alguien más). Prisma lo reporta como P2002 en las consultas normales
 * y dentro de `driverAdapterError` en el SQL crudo del writer de identidades.
 * @param error Lo que lanzó la transacción.
 */
export function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { code, meta } = error as {
    code?: unknown;
    meta?: { driverAdapterError?: { cause?: { kind?: unknown } } };
  };
  return code === 'P2002' || meta?.driverAdapterError?.cause?.kind === 'UniqueConstraintViolation';
}
