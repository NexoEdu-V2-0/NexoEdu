import type { PageQuery, TenantStatus } from '@nexoedu/shared';

/** Filtros de `GET /tenants` (contratos §6): paginación, búsqueda, estado y localidad. */
export interface TenantListParams extends PageQuery {
  status?: TenantStatus;
  localityId?: number;
}
