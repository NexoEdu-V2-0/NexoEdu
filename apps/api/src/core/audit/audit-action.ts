/**
 * Acciones que se registran en `audit_logs` (contratos.md §7).
 *
 * Por ahora solo las de S1. Cada PR que necesite una nueva la agrega aquí.
 */
export type AuditAction =
  | 'AUTH_LOGIN'
  | 'AUTH_LOGIN_FAILED'
  | 'AUTH_LOGOUT'
  | 'AUTH_REFRESH_REUSE'
  | 'TENANT_CREATED'
  | 'ADMIN_INVITED'
  | 'ADMIN_DEACTIVATED'
  | 'ADMIN_REACTIVATED'
  | 'STUDENT_INVITED'
  | 'STUDENT_CREATED'
  | 'STUDENT_UPDATED'
  | 'STUDENT_PROFILE_VIEWED'
  | 'STUDENT_VIEWED'
  | 'IMPORT_CONFIRMED'
  | 'CROSS_TENANT_DENIED'
  | 'MAIL_FAILED'
  | 'CONSENT_GIVEN'
  | 'CONSENT_POLICY_UPDATED';

/** Lo que recibe `AuditService.log()`. Actor, IP y correlationId salen del contexto. */
export interface AuditEntry {
  action: AuditAction;
  entityType?: string;
  entityId?: string;
  tenantId?: string | null;
  /** Datos extra. Nunca contraseñas, tokens ni datos personales. */
  metadata?: Record<string, unknown>;
}
