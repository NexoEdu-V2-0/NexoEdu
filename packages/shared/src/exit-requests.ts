import type { ConsentGuardian } from './consents';
import type { PageQuery } from './pagination';

/** Qué trámite es: se va a otro colegio o se retira sin matricularse en otro. */
export const ExitRequestKind = {
  TRANSFER: 'TRANSFER',
  WITHDRAWAL: 'WITHDRAWAL',
} as const;

/** Traslado a otro colegio o retiro. */
export type ExitRequestKind = (typeof ExitRequestKind)[keyof typeof ExitRequestKind];

/** Quién empezó el trámite: el estudiante desde su cuenta o el colegio directamente. */
export const ExitRequestedBy = {
  STUDENT: 'STUDENT',
  ADMIN: 'ADMIN',
} as const;

/** Quién empezó el trámite. */
export type ExitRequestedBy = (typeof ExitRequestedBy)[keyof typeof ExitRequestedBy];

/** Estado de una solicitud. Solo `PENDING` puede cambiar; las demás ya terminaron. */
export const ExitRequestStatus = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
} as const;

/** Estado de una solicitud de traslado o retiro. */
export type ExitRequestStatus = (typeof ExitRequestStatus)[keyof typeof ExitRequestStatus];

/** Largo máximo del motivo del trámite y de la respuesta del colegio. */
export const EXIT_REQUEST_TEXT_MAX_LENGTH = 500;

/** Cuerpo de `POST /me/exit-requests`. */
export interface CreateExitRequest {
  kind: ExitRequestKind;
  /** Motivo escrito por el estudiante o su acudiente. */
  reason: string;
  /** Obligatorio si el estudiante es menor de edad; si es mayor, no se envía. */
  guardian?: ConsentGuardian;
}

/** Una solicitud, como la ve el propio estudiante en "Mis trámites". */
export interface MyExitRequestItem {
  id: string;
  kind: ExitRequestKind;
  status: ExitRequestStatus;
  reason: string;
  /** Respuesta escrita del colegio; siempre viene si la rechazó. */
  decisionNote: string | null;
  /** Fecha en ISO 8601 UTC. */
  createdAt: string;
  /** Cuándo se respondió o se canceló, en ISO 8601 UTC; `null` si sigue pendiente. */
  closedAt: string | null;
}

/** Respuesta de `GET /me/exit-requests`. */
export interface MyExitRequestsResponse {
  /** `false` si ya tiene una solicitud pendiente o si no es un estudiante activo. */
  canRequest: boolean;
  /** Indica si la solicitud la debe confirmar el acudiente (menor de edad). */
  requiresGuardian: boolean;
  /** De la más reciente a la más antigua. */
  items: MyExitRequestItem[];
}

/** Datos del estudiante que necesita el colegio para reconocerlo en la lista. */
export interface ExitRequestStudent {
  id: string;
  firstNames: string;
  lastNames: string;
  documentTypeCode: string;
  documentNumber: string;
  gradeCode: string;
  groupName: string | null;
}

/** Una solicitud, como la ve el administrador del colegio. */
export interface ExitRequestItem extends MyExitRequestItem {
  requestedBy: ExitRequestedBy;
  student: ExitRequestStudent;
  /** Acudiente que confirmó la solicitud de un menor; `null` si no hizo falta. */
  guardian: ConsentGuardian | null;
}

/**
 * Filtros de `GET /exit-requests`. El orden es fijo: las pendientes primero y
 * luego de la más reciente a la más antigua.
 */
export interface ListExitRequestsQuery extends Omit<PageQuery, 'sort' | 'search'> {
  status?: ExitRequestStatus;
}

/** Cuerpo de `POST /exit-requests/:id/reject`. */
export interface RejectExitRequest {
  /** Qué falta o por qué no se acepta. El estudiante lo lee tal cual. */
  note: string;
}

/** Cuerpo de `POST /students/:id/withdraw`: el colegio lo retira sin solicitud previa. */
export interface WithdrawStudentRequest {
  kind: ExitRequestKind;
  reason: string;
}
