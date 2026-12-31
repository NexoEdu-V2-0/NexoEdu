import type { CreateStudentRequest } from '@nexoedu/shared';

/** Lo que se sabe de un estudiante que su colegio ya retiró. */
export interface ReleasedStudent {
  documentTypeCode: string;
  /** Fecha de nacimiento (YYYY-MM-DD) que tenía en el colegio que lo retiró. */
  birthDate: string;
  /** Correo con el que entra a su cuenta. */
  accountEmail: string;
  /** Nunca activó la cuenta, así que todavía necesita la invitación. */
  pendingActivation: boolean;
}

/** Documento que ya existe en el sistema, su colegio y la cuenta del estudiante. */
export interface TakenDocument {
  documentNumber: string;
  tenantId: string;
  userId: string;
  /** Solo viene si su colegio ya lo retiró; sin esto, el documento sigue ocupado. */
  released?: ReleasedStudent;
}

/** Cuenta de un estudiante retirado, lista para volver a matricularse. */
export type ReleasedDocument = TakenDocument & { released: ReleasedStudent };

/** Indica si el documento existe pero ya lo liberó su colegio. */
export function isReleased(taken: TakenDocument | undefined): taken is ReleasedDocument {
  return taken?.released !== undefined;
}

/**
 * Comprueba que el documento retirado sea de la misma persona que se matricula.
 * Sin esto, un número mal escrito le daría la cuenta de un estudiante a otro.
 * @param released Lo que había registrado.
 * @param input Lo que escribió el colegio nuevo.
 */
export function isSamePerson(
  released: ReleasedStudent,
  input: Pick<CreateStudentRequest, 'documentTypeCode' | 'birthDate'>,
): boolean {
  return (
    released.documentTypeCode === input.documentTypeCode && released.birthDate === input.birthDate
  );
}

/** Mensaje para el colegio nuevo. No dice en cuál está, para proteger los datos del menor. */
export const ACTIVE_ELSEWHERE_MESSAGE =
  'Este estudiante sigue activo en otra institución. Pide que lo retiren primero.';

/** Mensaje cuando el documento está libre pero no parece ser de la misma persona. */
export const DATA_MISMATCH_MESSAGE =
  'Ese documento ya está registrado con otros datos. Revisa el tipo de documento y la fecha de nacimiento.';
