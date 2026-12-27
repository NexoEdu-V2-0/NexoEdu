import { getFreshnessLight, type StudentDetail, type StudentListItem } from '@nexoedu/shared';
import type { StudentDetailRow, StudentListRow } from './students.repository';

/** Convierte las fechas del estudiante al contrato de la API y calcula su semáforo. */
export function toStudentDetail(row: StudentDetailRow): StudentDetail {
  const { birthDate, withdrawnAt, graduatedAt, dataUpdatedAt, occupationSince, ...details } = row;
  return {
    ...details,
    birthDate: birthDate.toISOString().slice(0, 10),
    withdrawnAt: withdrawnAt?.toISOString() ?? null,
    graduatedAt: graduatedAt?.toISOString() ?? null,
    dataUpdatedAt: dataUpdatedAt?.toISOString() ?? null,
    freshness: getFreshnessLight(dataUpdatedAt, new Date()),
    occupationSince: occupationSince?.toISOString().slice(0, 10) ?? null,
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
