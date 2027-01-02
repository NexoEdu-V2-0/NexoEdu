import type { PageQuery } from './pagination';

/**
 * Acciones que se registran en `audit_logs` (contratos.md §7).
 *
 * Cada responsable agrega aquí las acciones nuevas en el PR que las usa.
 */
export const AuditAction = {
  AUTH_LOGIN: 'AUTH_LOGIN',
  AUTH_LOGIN_FAILED: 'AUTH_LOGIN_FAILED',
  AUTH_LOGOUT: 'AUTH_LOGOUT',
  AUTH_REFRESH_REUSE: 'AUTH_REFRESH_REUSE',
  AUTH_PASSWORD_RESET: 'AUTH_PASSWORD_RESET',
  AUTH_PASSWORD_CHANGED: 'AUTH_PASSWORD_CHANGED',
  AUTH_MFA_ENABLED: 'AUTH_MFA_ENABLED',
  AUTH_MFA_FAILED: 'AUTH_MFA_FAILED',
  AUTH_MFA_DISABLED: 'AUTH_MFA_DISABLED',
  TENANT_CREATED: 'TENANT_CREATED',
  TENANT_UPDATED: 'TENANT_UPDATED',
  TENANT_DEACTIVATED: 'TENANT_DEACTIVATED',
  TENANT_REACTIVATED: 'TENANT_REACTIVATED',
  TENANT_LOGO_UPDATED: 'TENANT_LOGO_UPDATED',
  ADMIN_INVITED: 'ADMIN_INVITED',
  ADMIN_DEACTIVATED: 'ADMIN_DEACTIVATED',
  ADMIN_REACTIVATED: 'ADMIN_REACTIVATED',
  STUDENT_INVITED: 'STUDENT_INVITED',
  STUDENT_CREATED: 'STUDENT_CREATED',
  STUDENT_UPDATED: 'STUDENT_UPDATED',
  STUDENT_PROFILE_VIEWED: 'STUDENT_PROFILE_VIEWED',
  STUDENT_VIEWED: 'STUDENT_VIEWED',
  STUDENTS_GRADUATED: 'STUDENTS_GRADUATED',
  STUDENT_WITHDRAWN: 'STUDENT_WITHDRAWN',
  STUDENT_REENROLLED: 'STUDENT_REENROLLED',
  EXIT_REQUEST_CREATED: 'EXIT_REQUEST_CREATED',
  EXIT_REQUEST_CANCELLED: 'EXIT_REQUEST_CANCELLED',
  EXIT_REQUEST_REJECTED: 'EXIT_REQUEST_REJECTED',
  CROSS_TENANT_DENIED: 'CROSS_TENANT_DENIED',
  CONTEXTUAL_ACCESS_OPENED: 'CONTEXTUAL_ACCESS_OPENED',
  CONTEXTUAL_ACCESS_CLOSED: 'CONTEXTUAL_ACCESS_CLOSED',
  CONTEXTUAL_ACCESS_REQUEST: 'CONTEXTUAL_ACCESS_REQUEST',
  MAIL_FAILED: 'MAIL_FAILED',
  CONSENT_GIVEN: 'CONSENT_GIVEN',
  CONSENT_POLICY_UPDATED: 'CONSENT_POLICY_UPDATED',
  IMPORT_CONFIRMED: 'IMPORT_CONFIRMED',
  IMPORT_RETRIED: 'IMPORT_RETRIED',
  CAMPAIGN_CREATED: 'CAMPAIGN_CREATED',
  CAMPAIGN_UPDATED: 'CAMPAIGN_UPDATED',
  CAMPAIGN_IMAGE_UPDATED: 'CAMPAIGN_IMAGE_UPDATED',
  CAMPAIGN_DISCARDED: 'CAMPAIGN_DISCARDED',
  CAMPAIGN_STAGE_ADVANCED: 'CAMPAIGN_STAGE_ADVANCED',
  CAMPAIGN_DOCUMENT_UPDATED: 'CAMPAIGN_DOCUMENT_UPDATED',
  CAMPAIGN_DOCUMENT_SUBMITTED: 'CAMPAIGN_DOCUMENT_SUBMITTED',
  CAMPAIGN_DOCUMENT_VIEWED: 'CAMPAIGN_DOCUMENT_VIEWED',
  CAMPAIGN_DOCUMENT_REVIEWED: 'CAMPAIGN_DOCUMENT_REVIEWED',
  CAMPAIGN_DOCUMENTS_PURGED: 'CAMPAIGN_DOCUMENTS_PURGED',
  CAMPAIGN_REMINDER_SENT: 'CAMPAIGN_REMINDER_SENT',
  METRICS_RECALCULATED: 'METRICS_RECALCULATED',
} as const;

/** Qué pasó: una de las acciones sensibles que se auditan. */
export type AuditAction = (typeof AuditAction)[keyof typeof AuditAction];

/** Cómo se accedió al colegio: normal o con acceso contextual del superadmin (S4). */
export const AccessMode = {
  NORMAL: 'NORMAL',
  CONTEXTUAL_ACCESS: 'CONTEXTUAL_ACCESS',
} as const;

/** Modo de acceso con el que se hizo la acción. */
export type AccessMode = (typeof AccessMode)[keyof typeof AccessMode];

/** Una fila de la auditoría, tal como la muestra `GET /audit-logs`. */
export interface AuditLogItem {
  id: string;
  /** Fecha y hora en ISO 8601 UTC. */
  createdAt: string;
  action: AuditAction;
  /** Quién la hizo; `null` si no hubo sesión (por ejemplo, un login con correo desconocido). */
  actorUserId: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  tenantId: string | null;
  tenantName: string | null;
  entityType: string | null;
  entityId: string | null;
  accessMode: AccessMode;
  ip: string | null;
  correlationId: string | null;
  /** Datos extra de la acción. Nunca contraseñas, tokens ni datos personales. */
  metadata: Record<string, unknown> | null;
}

/**
 * Filtros de `GET /audit-logs`. Siempre va ordenado por `createdAt` de más
 * reciente a más antiguo, por eso no hay `sort` ni `search`.
 */
export interface ListAuditLogsQuery extends Omit<PageQuery, 'sort' | 'search'> {
  tenantId?: string;
  action?: AuditAction;
  /** Desde esta fecha (YYYY-MM-DD, hora de Bogotá), incluida. */
  from?: string;
  /** Hasta esta fecha (YYYY-MM-DD, hora de Bogotá), incluida. */
  to?: string;
}
