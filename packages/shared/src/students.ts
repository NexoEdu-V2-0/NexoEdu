import type { FreshnessLight } from './freshness';

/** Estados del estudiante en el colegio. El rol de su cuenta sigue siendo STUDENT. */
export const StudentStatus = {
  ACTIVE: 'ACTIVE',
  ALUMNI: 'ALUMNI',
  INACTIVE: 'INACTIVE',
} as const;

/** Estado académico del estudiante en el colegio. */
export type StudentStatus = (typeof StudentStatus)[keyof typeof StudentStatus];

/** Origen de un cambio en los datos de un estudiante (historial de cambios). */
export const ChangeSource = {
  ADMIN_EDIT: 'ADMIN_EDIT',
  STUDENT_PROFILE: 'STUDENT_PROFILE',
  STUDENT_CAMPAIGN: 'STUDENT_CAMPAIGN',
  IMPORT: 'IMPORT',
} as const;

/** Quién o qué provocó un cambio: el admin, el propio estudiante, una campaña o una carga. */
export type ChangeSource = (typeof ChangeSource)[keyof typeof ChangeSource];

/** Un campo que cambió: valores ya normalizados a texto (fechas como YYYY-MM-DD). */
export interface FieldChange {
  field: string;
  oldValue: string | null;
  newValue: string | null;
}

/** Datos que envía el administrador para crear un estudiante en su colegio. */
export interface CreateStudentRequest {
  documentTypeCode: string;
  documentNumber: string;
  firstNames: string;
  lastNames: string;
  /** Fecha de nacimiento en formato YYYY-MM-DD. */
  birthDate: string;
  genderCode: string;
  email: string;
  phone?: string | null;
  address?: string | null;
  localityId: number;
  neighborhoodId: number;
  gradeCode: string;
  groupName?: string | null;
  /** Solo se puede marcar en grado 11. Por defecto es false. */
  readyToGraduate?: boolean;
}

/** Datos personales, de contacto y académicos publicados en el detalle del estudiante. */
export interface StudentDetail {
  id: string;
  documentTypeCode: string;
  documentNumber: string;
  firstNames: string;
  lastNames: string;
  /** Fecha de nacimiento en formato YYYY-MM-DD. */
  birthDate: string;
  genderCode: string;
  email: string;
  phone: string | null;
  address: string | null;
  localityId: number;
  neighborhoodId: number;
  gradeCode: string;
  groupName: string | null;
  status: StudentStatus;
  readyToGraduate: boolean;
  /** Fecha de graduación en ISO 8601 UTC, si ya se registró. */
  graduatedAt: string | null;
  /** Última actualización de datos en ISO 8601 UTC, si existe. */
  dataUpdatedAt: string | null;
  freshness: FreshnessLight;
}
