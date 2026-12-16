import type { AuditAction } from '@nexoedu/shared';

// Las acciones viven en @nexoedu/shared/audit.ts (contratos.md §7); se
// re-exporta el tipo para que los imports de la API sigan funcionando.
export type { AuditAction };

/** Lo que recibe `AuditService.log()`. Actor, IP y correlationId salen del contexto. */
export interface AuditEntry {
  action: AuditAction;
  entityType?: string;
  entityId?: string;
  tenantId?: string | null;
  /**
   * Solo para casos sin sesión (un login fallido con un correo que sí existe).
   * Si viene, manda sobre el actor del contexto; `null` fuerza "sin actor".
   */
  actorUserId?: string | null;
  /** Datos extra. Nunca contraseñas, tokens ni datos personales. */
  metadata?: Record<string, unknown>;
}
