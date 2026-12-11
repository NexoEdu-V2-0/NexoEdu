import type { PageQuery, TenantStatus, TenantSummary } from '@nexoedu/shared';

/** Filtros de `GET /tenants` (contratos §6): paginación, búsqueda, estado y localidad. */
export interface TenantListParams extends PageQuery {
  status?: TenantStatus;
  localityId?: number;
}

/**
 * Administrador de un colegio, como lo mostramos en el detalle.
 *
 * TODO(T1.13): copia local de la forma de contratos §2.3. Cuando Daniel
 * publique `TenantDetail` en shared/tenants.ts se borra y se importa de ahí.
 */
export interface TenantAdmin {
  id: string;
  email: string;
  /** `UserStatus`: `PENDING_ACTIVATION` hasta que acepta la invitación. */
  status: 'PENDING_ACTIVATION' | 'ACTIVE' | 'DISABLED';
}

/**
 * Detalle de un colegio (`GET /tenants/:id`).
 *
 * TODO(T1.13): reemplazar por `TenantDetail` de `@nexoedu/shared`.
 */
export interface TenantDetail extends TenantSummary {
  admins: TenantAdmin[];
  studentCount: number;
  /** Última migración aplicada al schema del colegio; `null` si aún no tiene. */
  schemaVersion: string | null;
  /** Mensaje corto de por qué falló la preparación; solo cuando el estado es `ERROR`. */
  provisioningError: string | null;
}
