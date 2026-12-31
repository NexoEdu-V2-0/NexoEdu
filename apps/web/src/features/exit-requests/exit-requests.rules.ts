import {
  ExitRequestKind,
  ExitRequestStatus,
  StudentStatus,
  type ConsentGuardian,
  type CreateExitRequest,
  type ListExitRequestsQuery,
  type StudentDetail,
} from '@nexoedu/shared';
import { parsePageSize } from '@/components/ui/data-table.rules';

/** Nombre y explicación de cada trámite. */
export const EXIT_KIND_VIEW: Record<ExitRequestKind, { label: string; hint: string }> = {
  TRANSFER: { label: 'Traslado', hint: 'Va a seguir estudiando en otra institución.' },
  WITHDRAWAL: { label: 'Retiro', hint: 'Deja la institución sin matricularse en otra por ahora.' },
};

/** Etiqueta y color del estado de una solicitud. */
export const EXIT_STATUS_VIEW: Record<
  ExitRequestStatus,
  { label: string; variant: 'yellow' | 'green' | 'red' | 'gray' }
> = {
  PENDING: { label: 'Pendiente', variant: 'yellow' },
  ACCEPTED: { label: 'Aceptada', variant: 'green' },
  REJECTED: { label: 'Rechazada', variant: 'red' },
  CANCELLED: { label: 'Cancelada', variant: 'gray' },
};

/** Valores del formulario de la solicitud. El acudiente solo se usa si es menor. */
export interface ExitRequestFormValues {
  kind: ExitRequestKind;
  reason: string;
  guardian: ConsentGuardian;
}

/** Formulario vacío; los datos del acudiente nunca se precargan. */
export const EMPTY_EXIT_REQUEST_FORM: ExitRequestFormValues = {
  kind: ExitRequestKind.TRANSFER,
  reason: '',
  guardian: { fullName: '', documentTypeCode: '', documentNumber: '', relationship: '' },
};

/**
 * Arma el cuerpo de `POST /me/exit-requests`. Para un mayor de edad no se manda
 * `guardian`: la API lo rechaza con 400.
 */
export function toCreateExitRequest(
  { kind, reason, guardian }: ExitRequestFormValues,
  requiresGuardian: boolean,
): CreateExitRequest {
  const request: CreateExitRequest = { kind, reason: reason.trim() };
  if (requiresGuardian) {
    request.guardian = {
      fullName: guardian.fullName.trim(),
      documentTypeCode: guardian.documentTypeCode,
      documentNumber: guardian.documentNumber.trim(),
      relationship: guardian.relationship.trim(),
    };
  }
  return request;
}

/** Lee la página y el estado de la URL. Lo que no tenga sentido se ignora. */
export function parseExitRequestParams(search: URLSearchParams): ListExitRequestsQuery {
  const page = Number(search.get('page'));
  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: parsePageSize(search),
    status: Object.values(ExitRequestStatus).find((value) => value === search.get('status')),
  };
}

/** Si el colegio puede retirar al estudiante: ni egresado ni ya retirado. */
export function canWithdraw({
  status,
  withdrawnAt,
}: Pick<StudentDetail, 'status' | 'withdrawnAt'>): boolean {
  return status !== StudentStatus.ALUMNI && withdrawnAt === null;
}
