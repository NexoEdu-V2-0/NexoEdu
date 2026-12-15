import { getFreshnessLight, type StudentDetail } from '@nexoedu/shared';
import type { StudentDetailRow } from './students.repository';

/** Convierte las fechas del estudiante al contrato de la API y calcula su semáforo. */
export function toStudentDetail(row: StudentDetailRow): StudentDetail {
  const { birthDate, graduatedAt, dataUpdatedAt, ...details } = row;
  return {
    ...details,
    birthDate: birthDate.toISOString().slice(0, 10),
    graduatedAt: graduatedAt?.toISOString() ?? null,
    dataUpdatedAt: dataUpdatedAt?.toISOString() ?? null,
    freshness: getFreshnessLight(dataUpdatedAt, new Date()),
  };
}
