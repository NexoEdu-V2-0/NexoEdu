import { getFreshnessLight, type StudentDetail, type StudentListItem } from '@nexoedu/shared';
import { legacyOccupation } from './occupation.rules';
import type { StudentDetailRow, StudentListRow } from './students.repository';

/** Una columna `date` como `YYYY-MM-DD`. */
function toDateOnly(date: Date | null): string | null {
  return date?.toISOString().slice(0, 10) ?? null;
}

/**
 * Convierte las fechas del estudiante al contrato de la API y calcula su semáforo.
 * El `userId` se queda en el servidor.
 * @param row Fila del colegio.
 * @param pendingActivation Si la cuenta en public sigue sin activarse.
 */
export function toStudentDetail(row: StudentDetailRow, pendingActivation: boolean): StudentDetail {
  const {
    userId,
    birthDate,
    withdrawnAt,
    graduatedAt,
    dataUpdatedAt,
    studySince,
    workSince,
    ...details
  } = row;
  void userId;
  const legacy = legacyOccupation(row);
  return {
    ...details,
    pendingActivation,
    birthDate: birthDate.toISOString().slice(0, 10),
    withdrawnAt: withdrawnAt?.toISOString() ?? null,
    graduatedAt: graduatedAt?.toISOString() ?? null,
    dataUpdatedAt: dataUpdatedAt?.toISOString() ?? null,
    freshness: getFreshnessLight(dataUpdatedAt, new Date()),
    studySince: toDateOnly(studySince),
    workSince: toDateOnly(workSince),
    occupationPlace: legacy.occupationPlace,
    occupationSince: toDateOnly(legacy.occupationSince),
  };
}

/**
 * Arma una fila de la lista. El `userId` se queda en el servidor: solo se usó
 * para saber si la cuenta está pendiente de activación.
 * @param row Fila del colegio.
 * @param pendingActivation Si la cuenta en public sigue sin activarse.
 * @param now Instante que se toma como "hoy" para el semáforo.
 */
export function toStudentListItem(
  row: StudentListRow,
  pendingActivation: boolean,
  now: Date,
): StudentListItem {
  return {
    id: row.id,
    documentTypeCode: row.documentTypeCode,
    documentNumber: row.documentNumber,
    firstNames: row.firstNames,
    lastNames: row.lastNames,
    gradeCode: row.gradeCode,
    groupName: row.groupName,
    status: row.status,
    dataUpdatedAt: row.dataUpdatedAt?.toISOString() ?? null,
    freshness: getFreshnessLight(row.dataUpdatedAt, now),
    pendingActivation,
  };
}
