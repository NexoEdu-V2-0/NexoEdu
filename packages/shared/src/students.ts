import type { FreshnessLight } from './freshness';
import type { PageQuery } from './pagination';

/** Estados del estudiante en el colegio. El rol de su cuenta sigue siendo STUDENT. */
export const StudentStatus = {
  ACTIVE: 'ACTIVE',
  ALUMNI: 'ALUMNI',
  INACTIVE: 'INACTIVE',
} as const;

/** Estado académico del estudiante en el colegio. */
export type StudentStatus = (typeof StudentStatus)[keyof typeof StudentStatus];

/** Ocupación de un egresado (o de un estudiante que la reporta en una campaña). */
export const OccupationStatus = {
  STUDYING: 'STUDYING',
  WORKING: 'WORKING',
  BOTH: 'BOTH',
  NEITHER: 'NEITHER',
} as const;

/** Si estudia, trabaja, ambas o ninguna. Espejo del enum de la base. */
export type OccupationStatus = (typeof OccupationStatus)[keyof typeof OccupationStatus];

/**
 * Cuerpo de `PUT /me/student/occupation` (HU-35, solo egresados). Los límites
 * son los mismos de `CampaignDataUpdate` (HU-44).
 *
 * Estudio y trabajo van por separado y `status` decide qué pareja se acepta:
 * `STUDYING` solo la de estudio, `WORKING` solo la de trabajo, `BOTH` las dos y
 * `NEITHER` ninguna. Lo que no corresponde va vacío (`null` o sin enviar). Todos
 * son opcionales.
 */
export interface OccupationRequest {
  status: OccupationStatus;
  /** Dónde estudia: máximo 150 caracteres. */
  studyPlace?: string | null;
  /** Desde cuándo estudia: `YYYY-MM-DD`, no puede ser futura. */
  studySince?: string | null;
  /** Dónde trabaja: máximo 150 caracteres. */
  workPlace?: string | null;
  /** Desde cuándo trabaja: `YYYY-MM-DD`, no puede ser futura. */
  workSince?: string | null;
  /**
   * @deprecated Usa `studyPlace` y `workPlace`. Mientras el front cambia, la API
   * todavía lo acepta y, solo si no llega ninguno de los campos nuevos, lo
   * reparte según `status`: `STUDYING` a estudio, `WORKING` a trabajo y `BOTH` el
   * mismo valor a las dos parejas. Se quita cuando el front use los nuevos.
   */
  place?: string | null;
  /**
   * @deprecated Usa `studySince` y `workSince`. Se reparte igual que `place` y se
   * quita junto con él.
   */
  since?: string | null;
}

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

/** Quién hizo un cambio del historial. */
export interface ChangeHistoryAuthor {
  id: string;
  /**
   * Igual que en `SessionUser`: primer nombre y primer apellido para el
   * estudiante. `null` para el admin y el superadmin, que no tienen nombre
   * guardado: ahí la web muestra el correo.
   */
  displayName: string | null;
  email: string;
}

/** Fila de `GET /students/:id/history` (HU-32): un campo que cambió. */
export interface ChangeHistoryItem {
  id: string;
  field: string;
  oldValue: string | null;
  newValue: string | null;
  source: ChangeSource;
  /** Fecha del cambio en ISO 8601 UTC. */
  changedAt: string;
  /** `null` si el cambio lo hizo el sistema. */
  changedBy: ChangeHistoryAuthor | null;
}

/**
 * Parámetros de `GET /students/:id/history`. El orden es fijo, del cambio más
 * reciente al más antiguo, así que no se aceptan `sort` ni `search`.
 */
export type StudentHistoryQuery = Omit<PageQuery, 'sort' | 'search'>;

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
  /** La cuenta aún no se activa. Mientras tanto la institución puede corregir el correo. */
  pendingActivation: boolean;
  phone: string | null;
  address: string | null;
  localityId: number;
  neighborhoodId: number;
  gradeCode: string;
  groupName: string | null;
  status: StudentStatus;
  /**
   * Cuándo se retiró del colegio, en ISO 8601 UTC. `null` si sigue matriculado:
   * un INACTIVE sin esta fecha solo está pausado y no puede matricularse en otro colegio.
   */
  withdrawnAt: string | null;
  readyToGraduate: boolean;
  /** Fecha de graduación en ISO 8601 UTC, si ya se registró. */
  graduatedAt: string | null;
  /** Última actualización de datos en ISO 8601 UTC, si existe. */
  dataUpdatedAt: string | null;
  freshness: FreshnessLight;
  /** Ocupación reportada; `null` si nunca la ha reportado. */
  occupationStatus: OccupationStatus | null;
  studyPlace: string | null;
  /** Desde cuándo estudia, en formato YYYY-MM-DD. */
  studySince: string | null;
  workPlace: string | null;
  /** Desde cuándo trabaja, en formato YYYY-MM-DD. */
  workSince: string | null;
  /**
   * @deprecated Usa `studyPlace` y `workPlace`. La API lo sigue mandando
   * calculado (lo de estudio y, si no hay, lo de trabajo) mientras el front cambia.
   */
  occupationPlace: string | null;
  /**
   * Desde cuándo, en formato YYYY-MM-DD.
   *
   * @deprecated Usa `studySince` y `workSince`. Se calcula igual que
   * `occupationPlace`.
   */
  occupationSince: string | null;
}

/**
 * Filtros de `GET /students` (HU-28). El orden es fijo (egresados al final y luego
 * por apellidos), así que `sort` no se acepta.
 */
export interface ListStudentsQuery extends Omit<PageQuery, 'sort'> {
  /** Código del catálogo de grados, por ejemplo `'9'`. */
  grade?: string;
  /** Si no llega, la lista trae ACTIVE y ALUMNI; los INACTIVE solo salen pidiéndolos. */
  status?: StudentStatus;
  /** Semáforo de vigencia de los datos. */
  freshness?: FreshnessLight;
  /** `true`: solo cuentas sin activar; `false`: solo las que ya no están pendientes. */
  pendingActivation?: boolean;
}

/**
 * Fila de la lista de estudiantes del colegio. Sin correo, teléfono ni fecha de
 * nacimiento: son datos de menores y solo salen en el detalle.
 */
export interface StudentListItem {
  id: string;
  documentTypeCode: string;
  documentNumber: string;
  firstNames: string;
  lastNames: string;
  gradeCode: string;
  groupName: string | null;
  status: StudentStatus;
  /** Última actualización de datos en ISO 8601 UTC, si existe. */
  dataUpdatedAt: string | null;
  freshness: FreshnessLight;
  /** La cuenta aún no se activa: el front muestra "Reenviar invitación". */
  pendingActivation: boolean;
}

/**
 * Cambios académicos que el admin hace a un estudiante de su colegio (HU-29).
 * Todos son opcionales, pero debe venir al menos uno. No hay campo de colegio:
 * el estudiante no se puede mover de colegio desde aquí.
 */
export interface UpdateStudentAcademicRequest {
  /** Código del catálogo de grados. */
  gradeCode?: string;
  /**
   * Solo ACTIVE ↔ INACTIVE. Graduar (pasar a ALUMNI) es de HU-34, y un egresado
   * no vuelve a ACTIVE ni a INACTIVE desde aquí.
   */
  status?: StudentStatus;
  /** `null` borra el grupo. */
  groupName?: string | null;
  /**
   * Solo en grado 11. Si se cambia el grado de 11 a otro y la marca está puesta,
   * hay que mandar `false` en la misma petición.
   */
  readyToGraduate?: boolean;
}

/**
 * Correcciones que el admin hace a los datos personales de un estudiante (HU-103).
 * Todos los campos son opcionales, pero debe venir al menos uno. El correo solo se
 * acepta si la cuenta aún no se activa, porque con él se inicia sesión.
 */
export type UpdateStudentPersonalRequest = Partial<
  Omit<CreateStudentRequest, 'gradeCode' | 'groupName' | 'readyToGraduate'>
>;

/** Máximo de estudiantes que se pueden graduar en una sola petición. */
export const MAX_GRADUATE_BATCH = 500;

/**
 * Por qué no se graduó un estudiante. Si cumple varios motivos, se devuelve
 * solo el primero en el orden en que están aquí.
 *
 * - `NOT_FOUND`: no existe en este colegio. Un id de otro colegio también cae
 *   aquí, así no se puede adivinar qué ids existen.
 * - `ALREADY_ALUMNI`: ya es egresado.
 * - `INACTIVE`: está inactivo.
 * - `NOT_GRADE_11`: no está en grado 11.
 * - `NOT_READY_TO_GRADUATE`: no está marcado "por graduarse".
 */
export const GraduateSkipReason = {
  NOT_FOUND: 'NOT_FOUND',
  ALREADY_ALUMNI: 'ALREADY_ALUMNI',
  INACTIVE: 'INACTIVE',
  NOT_GRADE_11: 'NOT_GRADE_11',
  NOT_READY_TO_GRADUATE: 'NOT_READY_TO_GRADUATE',
} as const;

/** Tipo de los valores posibles de {@link GraduateSkipReason}. */
export type GraduateSkipReason = (typeof GraduateSkipReason)[keyof typeof GraduateSkipReason];

/** Cuerpo de `POST /students/graduate` (HU-34). */
export interface GraduateStudentsRequest {
  /** Ids (uuid) de los estudiantes: de 1 a {@link MAX_GRADUATE_BATCH}, sin repetidos. */
  studentIds: string[];
}

/** Estudiante que no se pudo graduar y el motivo. */
export interface GraduateSkippedStudent {
  studentId: string;
  reason: GraduateSkipReason;
}

/** Resultado de `POST /students/graduate`. */
export interface GraduateStudentsResponse {
  /** Cuántos pasaron a egresados. */
  graduated: number;
  skipped: GraduateSkippedStudent[];
}
