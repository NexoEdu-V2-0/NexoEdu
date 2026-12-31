import {
  ExitRequestKind,
  StudentStatus,
  type CreateExitRequest,
  type ExitRequestItem,
  type MyExitRequestItem,
} from '@nexoedu/shared';
import { isMinorOn } from '../../core/auth/activation.rules';
import { bogotaToday } from '../campaigns/eligibility.rules';
import type { ExitRequestRow, ExitRequestWithStudentRow } from './exit-requests.repository';

/** Lo que se mira del estudiante para saber si puede irse del colegio. */
export interface WithdrawableStudent {
  status: StudentStatus;
  withdrawnAt: Date | null;
}

/**
 * Indica si el estudiante es menor de edad hoy en Bogotá; en ese caso la solicitud
 * la confirma su acudiente, igual que el consentimiento.
 * @param birthDate Fecha de nacimiento como sale de la base.
 * @param now Instante que se toma como "ahora".
 */
export function requiresGuardian(birthDate: Date, now: Date): boolean {
  return isMinorOn(birthDate.toISOString().slice(0, 10), bogotaToday(now));
}

/**
 * Explica por qué un estudiante no puede retirarse del colegio.
 * @param student Estado actual del estudiante.
 * @returns El mensaje para mostrar, o `null` si se puede retirar.
 */
export function findWithdrawalProblem(student: WithdrawableStudent): string | null {
  if (student.withdrawnAt !== null) return 'Este estudiante ya está retirado de la institución.';
  // El egresado ya terminó aquí y sigue entrando para reportar su ocupación.
  if (student.status === StudentStatus.ALUMNI) return 'Un egresado no se puede retirar.';
  return null;
}

/**
 * Revisa que los datos del acudiente vengan solo cuando hacen falta.
 * @param minor Si el estudiante es menor de edad.
 * @param input Solicitud ya validada en formato por el DTO.
 * @returns El mensaje del error, o `null` si está bien.
 */
export function findGuardianProblem(
  minor: boolean,
  input: Pick<CreateExitRequest, 'guardian'>,
): string | null {
  if (minor && !input.guardian) return 'El acudiente debe confirmar la solicitud con sus datos.';
  if (!minor && input.guardian) return 'El estudiante es mayor de edad: no hace falta acudiente.';
  return null;
}

/** Motivo con el que se cierra la membresía según el trámite (contratos.md §3.2). */
export function toMembershipEndReason(kind: ExitRequestKind): 'TRANSFER' | 'WITHDRAWN' {
  return kind === ExitRequestKind.TRANSFER ? 'TRANSFER' : 'WITHDRAWN';
}

/** Pasa una solicitud al formato que ve el estudiante. */
export function toMyExitRequest(row: ExitRequestRow): MyExitRequestItem {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    reason: row.reason,
    decisionNote: row.decisionNote,
    createdAt: row.createdAt.toISOString(),
    closedAt: row.closedAt?.toISOString() ?? null,
  };
}

/** Pasa una solicitud al formato que ve el colegio, con el estudiante y su acudiente. */
export function toExitRequest(row: ExitRequestWithStudentRow): ExitRequestItem {
  const { guardianFullName, guardianDocumentType, guardianDocumentNumber, guardianRelationship } =
    row;
  return {
    ...toMyExitRequest(row),
    requestedBy: row.requestedBy,
    student: row.student,
    guardian:
      guardianFullName && guardianDocumentType && guardianDocumentNumber && guardianRelationship
        ? {
            fullName: guardianFullName,
            documentTypeCode: guardianDocumentType,
            documentNumber: guardianDocumentNumber,
            relationship: guardianRelationship,
          }
        : null,
  };
}
