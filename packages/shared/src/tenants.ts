/**
 * Estados de un colegio (tenant). Espeja el enum `TenantStatus` de Prisma.
 *
 * - `PROVISIONING`: se está creando su schema; todavía no se puede usar.
 * - `ACTIVE`: listo para trabajar.
 * - `ERROR`: el provisioning falló; el superadmin puede reintentarlo.
 * - `INACTIVE`: desactivado por el superadmin (sus datos se conservan).
 */
export const TenantStatus = {
  PROVISIONING: 'PROVISIONING',
  ACTIVE: 'ACTIVE',
  ERROR: 'ERROR',
  INACTIVE: 'INACTIVE',
} as const;

/** Tipo de los valores posibles de {@link TenantStatus}. */
export type TenantStatus = (typeof TenantStatus)[keyof typeof TenantStatus];

/**
 * Cuerpo de `POST /tenants` (alta de colegio, solo superadmin).
 *
 * No lleva `localityId`: la localidad sale del barrio, así no puede llegar
 * un barrio que no pertenezca a la localidad enviada.
 */
export interface CreateTenantRequest {
  /** Nombre del colegio. */
  name: string;
  /** Código DANE: exactamente 12 dígitos. */
  daneCode: string;
  /** Id del barrio donde queda el colegio (catálogo de `GET /catalogs`). */
  neighborhoodId: number;
  /** Correo del primer administrador del colegio; recibe la invitación. */
  adminEmail: string;
}

/**
 * Resumen de un colegio: lo que devuelve el alta (202) y cada fila de la lista.
 */
export interface TenantSummary {
  id: string;
  name: string;
  daneCode: string;
  status: TenantStatus;
  /** Localidad calculada desde el barrio; solo para mostrar. */
  locality: { id: number; name: string };
  /** Fecha de creación en ISO 8601 (UTC). */
  createdAt: string;
}
