import { AuditAction, Role, type AuditLogItem, type ListAuditLogsQuery } from '@nexoedu/shared';
import { parsePageSize } from '@/components/ui/data-table.rules';
import { formatBogotaDate } from '@/lib/dates';

/** Filtros de la auditoría que viven en la URL. */
export type AuditFilterKey = 'tenantId' | 'action' | 'from' | 'to';

interface AuditActionGroup {
  label: string;
  actions: Record<string, string>;
}

// Agrupadas por tema para encontrarlas rápido en el filtro.
const ACTION_GROUPS: AuditActionGroup[] = [
  {
    label: 'Cuentas y acceso',
    actions: {
      AUTH_LOGIN: 'Inicio de sesión',
      AUTH_LOGIN_FAILED: 'Inicio de sesión fallido',
      AUTH_LOGOUT: 'Cierre de sesión',
      AUTH_REFRESH_REUSE: 'Sesión reutilizada',
      AUTH_PASSWORD_RESET: 'Contraseña restablecida',
      AUTH_PASSWORD_CHANGED: 'Contraseña cambiada',
      AUTH_MFA_ENABLED: 'Verificación en dos pasos activada',
      AUTH_MFA_DISABLED: 'Verificación en dos pasos desactivada',
      AUTH_MFA_FAILED: 'Verificación en dos pasos fallida',
      CROSS_TENANT_DENIED: 'Acceso a otra institución denegado',
      CONTEXTUAL_ACCESS_OPENED: 'Modo soporte abierto',
      CONTEXTUAL_ACCESS_CLOSED: 'Modo soporte cerrado',
      CONTEXTUAL_ACCESS_REQUEST: 'Consulta en modo soporte',
    },
  },
  {
    label: 'Instituciones',
    actions: {
      TENANT_CREATED: 'Institución registrada',
      TENANT_UPDATED: 'Institución editada',
      TENANT_DEACTIVATED: 'Institución desactivada',
      TENANT_REACTIVATED: 'Institución reactivada',
      ADMIN_INVITED: 'Administrador invitado',
      ADMIN_DEACTIVATED: 'Administrador desactivado',
      ADMIN_REACTIVATED: 'Administrador reactivado',
    },
  },
  {
    label: 'Estudiantes',
    actions: {
      STUDENT_INVITED: 'Estudiante invitado',
      STUDENT_CREATED: 'Estudiante creado',
      STUDENT_UPDATED: 'Estudiante actualizado',
      STUDENT_VIEWED: 'Ficha de estudiante consultada',
      STUDENT_PROFILE_VIEWED: 'Perfil propio consultado',
      STUDENTS_GRADUATED: 'Estudiantes graduados',
      EXIT_REQUEST_CREATED: 'Traslado o retiro solicitado',
      EXIT_REQUEST_CANCELLED: 'Solicitud de traslado o retiro cancelada',
      EXIT_REQUEST_REJECTED: 'Solicitud de traslado o retiro rechazada',
      STUDENT_WITHDRAWN: 'Estudiante retirado de la institución',
      STUDENT_REENROLLED: 'Estudiante matriculado de nuevo',
      IMPORT_CONFIRMED: 'Carga masiva confirmada',
      IMPORT_RETRIED: 'Carga masiva reintentada',
      CONSENT_GIVEN: 'Autorización de datos aceptada',
      CONSENT_POLICY_UPDATED: 'Política de datos publicada',
    },
  },
  {
    label: 'Campañas y sistema',
    actions: {
      CAMPAIGN_CREATED: 'Campaña creada',
      CAMPAIGN_UPDATED: 'Campaña editada',
      TENANT_LOGO_UPDATED: 'Logo de la institución cambiado',
      CAMPAIGN_IMAGE_UPDATED: 'Imagen de campaña cambiada',
      CAMPAIGN_STAGE_ADVANCED: 'Campaña pasada a la siguiente etapa',
      CAMPAIGN_DISCARDED: 'Borrador de campaña descartado',
      CAMPAIGN_DOCUMENT_UPDATED: 'Documento de campaña cambiado',
      CAMPAIGN_DOCUMENT_SUBMITTED: 'Documento de campaña enviado',
      CAMPAIGN_DOCUMENT_VIEWED: 'Documento de un estudiante abierto',
      CAMPAIGN_DOCUMENT_REVIEWED: 'Documento de un estudiante revisado',
      CAMPAIGN_DOCUMENTS_PURGED: 'Documentos de campañas borrados por antigüedad',
      CAMPAIGN_REMINDER_SENT: 'Recordatorio de campaña enviado',
      MAIL_FAILED: 'Correo no enviado',
      METRICS_RECALCULATED: 'Indicadores recalculados',
    },
  },
];

const ACTION_LABELS: Record<string, string> = Object.assign(
  {},
  ...ACTION_GROUPS.map((group) => group.actions),
);

const ROLE_LABELS: Record<string, string> = {
  [Role.SUPER_ADMIN]: 'Superadministrador',
  [Role.INSTITUTION_ADMIN]: 'Administrador de institución',
  [Role.STUDENT]: 'Estudiante',
};

// Lo que conviene revisar primero sale en rojo.
const ALERT_ACTIONS: string[] = [
  AuditAction.AUTH_LOGIN_FAILED,
  AuditAction.AUTH_MFA_FAILED,
  AuditAction.AUTH_REFRESH_REUSE,
  AuditAction.CROSS_TENANT_DENIED,
  AuditAction.MAIL_FAILED,
];

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Nombre en español de una acción. Si la API estrena una que la web aún no
 * conoce, se muestra su código para no esconder la fila.
 */
export function auditActionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

/** Si la acción señala un problema (acceso negado, inicio fallido, correo sin enviar). */
export function isAlertAction(action: string): boolean {
  return ALERT_ACTIONS.includes(action);
}

/**
 * Opciones del filtro de acción por grupo. Solo entran las de `AuditAction`,
 * porque la API rechaza cualquier otra; las que no tengan grupo van al final.
 */
export function auditActionOptions(): { label: string; actions: AuditAction[] }[] {
  const known = Object.values(AuditAction);
  const groups = ACTION_GROUPS.map(({ label, actions }) => ({
    label,
    actions: known.filter((action) => action in actions),
  }));
  const rest = known.filter((action) => !(action in ACTION_LABELS));
  return rest.length > 0 ? [...groups, { label: 'Otras', actions: rest }] : groups;
}

/**
 * Quién hizo la acción. No siempre hay una cuenta: un inicio fallido con un
 * correo que no existe no tiene dueño, y las tareas automáticas tampoco.
 */
export function auditActor(item: AuditLogItem): { name: string; role: string | null } {
  const role = item.actorRole ? (ROLE_LABELS[item.actorRole] ?? item.actorRole) : null;
  if (item.actorUserId) return { name: item.actorEmail ?? item.actorUserId, role };
  if (item.action === AuditAction.AUTH_LOGIN_FAILED) return { name: 'Correo no registrado', role };
  // Sin IP no hubo una petición detrás: fue un proceso del sistema.
  return { name: item.ip ? 'Sin sesión' : 'Sistema', role };
}

/** Fecha y hora de Bogotá, con segundos para ordenar lo que pasó casi a la vez. */
export function auditDate(iso: string): { date: string; time: string } {
  const time = new Intl.DateTimeFormat('es-CO', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    timeZone: 'America/Bogota',
  }).format(new Date(iso));
  return { date: formatBogotaDate(iso), time };
}

/**
 * Si el texto es un día real `YYYY-MM-DD` que sirve de filtro. Descarta los años
 * a medio escribir: al teclear "2026", el campo pasa por "0002", "0020" y "0202".
 */
export function isAuditDay(value: string): boolean {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // "2026-02-31" no falla al convertirlo: se corre a marzo, por eso se compara.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/**
 * Arma los filtros a partir de la URL. Lo que no tenga sentido se ignora: la
 * API respondería 400.
 */
export function parseAuditParams(search: URLSearchParams): ListAuditLogsQuery {
  const page = Number(search.get('page'));
  const params: ListAuditLogsQuery = {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: parsePageSize(search),
  };
  const tenantId = search.get('tenantId');
  if (tenantId && UUID.test(tenantId)) params.tenantId = tenantId;

  const action = Object.values(AuditAction).find((value) => value === search.get('action'));
  if (action) params.action = action;

  for (const key of ['from', 'to'] as const) {
    const day = search.get(key);
    if (day && isAuditDay(day)) params[key] = day;
  }
  return params;
}

/** Si las fechas están al revés. Se pueden comparar como texto por ser `YYYY-MM-DD`. */
export function isRangeInverted({ from, to }: Pick<ListAuditLogsQuery, 'from' | 'to'>): boolean {
  return Boolean(from && to && from > to);
}
