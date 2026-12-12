import { randomBytes } from 'node:crypto';
import type { TenantStatus, TenantSummary } from '@nexoedu/shared';

/**
 * Nombre del schema de un colegio nuevo: `tenant_` + 12 hexadecimales
 * aleatorios (sprint-1, T1.8). No sale del nombre ni del DANE del colegio, así
 * nadie puede adivinarlo ni meter caracteres raros en él.
 */
export function newSchemaName(): string {
  return `tenant_${randomBytes(6).toString('hex')}`;
}

/**
 * Slug del colegio: nombre en minúsculas, sin tildes y con guiones, más el
 * DANE al final. El DANE ya es único, así el slug también lo es sin tener que
 * probar variantes contra la base.
 * @example buildSlug('IED Simón Bolívar', '108001000001') // 'ied-simon-bolivar-108001000001'
 */
export function buildSlug(name: string, daneCode: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // quita las tildes que deja separadas el NFD
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  return base ? `${base}-${daneCode}` : daneCode;
}

/** Colegio con su localidad, tal como lo trae el repositorio. */
export interface TenantWithLocality {
  id: string;
  name: string;
  daneCode: string;
  status: TenantStatus;
  createdAt: Date;
  neighborhood: { locality: { id: number; name: string } };
}

/** Convierte la fila del repositorio en el `TenantSummary` del contrato. */
export function toTenantSummary(tenant: TenantWithLocality): TenantSummary {
  return {
    id: tenant.id,
    name: tenant.name,
    daneCode: tenant.daneCode,
    status: tenant.status,
    locality: { id: tenant.neighborhood.locality.id, name: tenant.neighborhood.locality.name },
    createdAt: tenant.createdAt.toISOString(),
  };
}
