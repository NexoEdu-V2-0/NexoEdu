import { randomBytes } from 'node:crypto';
import type {
  MySchool,
  SchoolInfo,
  TenantAdmin,
  TenantDetail,
  TenantStatus,
  TenantSummary,
  UpdateTenantRequest,
  UserStatus,
} from '@nexoedu/shared';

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
  // Se parte por todo lo que no sea letra o número y se une con guiones; así no
  // quedan guiones repetidos ni en los extremos sin usar regex con `-+$`, que
  // CodeQL marca como lenta con textos largos llenos de guiones.
  const words = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // quita las tildes que deja separadas el NFD
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 0);
  let base = words.join('-').slice(0, 60);
  if (base.endsWith('-')) base = base.slice(0, -1);
  return base ? `${base}-${daneCode}` : daneCode;
}

/** Colegio con su localidad, tal como lo trae el repositorio. */
export interface TenantWithLocality {
  id: string;
  name: string;
  daneCode: string;
  status: TenantStatus;
  createdAt: Date;
  /** Clave del logo en el almacenamiento; nunca sale en las respuestas. */
  logoKey: string | null;
  neighborhood: { locality: { id: number; name: string } };
}

/**
 * Convierte la fila del repositorio en el `TenantSummary` del contrato.
 * @param logoUrl URL ya firmada por el servicio; `null` si el colegio no tiene logo.
 */
export function toTenantSummary(tenant: TenantWithLocality, logoUrl: string | null): TenantSummary {
  return {
    id: tenant.id,
    name: tenant.name,
    daneCode: tenant.daneCode,
    status: tenant.status,
    locality: { id: tenant.neighborhood.locality.id, name: tenant.neighborhood.locality.name },
    createdAt: tenant.createdAt.toISOString(),
    logoUrl,
  };
}

/** Campos por los que se puede ordenar la lista de colegios. */
export const TENANT_SORT_FIELDS = ['name', 'daneCode', 'createdAt'] as const;

/** Valores aceptados en `sort`: el campo, o el campo con `-` delante para orden descendente. */
export const TENANT_SORT_VALUES = TENANT_SORT_FIELDS.flatMap((field) => [field, `-${field}`]);

/** Orden ya interpretado, listo para el repositorio. */
export interface TenantSort {
  field: (typeof TENANT_SORT_FIELDS)[number];
  direction: 'asc' | 'desc';
}

/**
 * Interpreta el `sort` de la lista (contratos §6.1: `campo` o `-campo`).
 * Sin `sort` se ordena por nombre. El DTO ya validó el valor, pero si llega
 * algo desconocido también se cae al orden por nombre en vez de fallar.
 * @example parseTenantSort('-createdAt') // { field: 'createdAt', direction: 'desc' }
 */
export function parseTenantSort(sort?: string): TenantSort {
  const descending = sort?.startsWith('-') ?? false;
  const field = descending ? sort?.slice(1) : sort;
  const known = TENANT_SORT_FIELDS.find((candidate) => candidate === field);
  if (!known) return { field: 'name', direction: 'asc' };
  return { field: known, direction: descending ? 'desc' : 'asc' };
}

/** Colegio con lo que pide el detalle, tal como lo trae el repositorio. */
export interface TenantWithDetail extends TenantWithLocality {
  neighborhood: { id: number; name: string; locality: { id: number; name: string } };
  principalName: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  schemaName: string;
  schemaVersion: string | null;
  provisioningError: string | null;
  memberships: { user: { id: string; email: string; status: UserStatus } }[];
}

/**
 * Un admin desactivado y reactivado varias veces deja varias membresías en el
 * mismo colegio: se queda con una sola entrada por usuario, en el orden en que
 * aparece por primera vez. El estado que se muestra es el de la cuenta.
 */
export function uniqueAdmins(memberships: TenantWithDetail['memberships']): TenantAdmin[] {
  const seen = new Set<string>();
  const admins: TenantAdmin[] = [];
  for (const { user } of memberships) {
    if (seen.has(user.id)) continue;
    seen.add(user.id);
    admins.push({ id: user.id, email: user.email, status: user.status });
  }
  return admins;
}

/** Qué hay que hacer con un admin cuando el superadmin pide cambiar su estado. */
export type AdminStatusAction = 'NONE' | 'DEACTIVATE' | 'REACTIVATE' | 'BLOCKED_BY_OTHER_TENANT';

/**
 * Decide qué hacer según el estado pedido y la situación actual del admin.
 * Pedir el estado que ya tiene no cambia nada (es idempotente). Desactivar a
 * quien ya no tiene membresía aquí tampoco hace nada: si hoy administra otro
 * colegio, deshabilitar su cuenta le quitaría el acceso al colegio equivocado.
 */
export function decideAdminStatusAction(input: {
  requested: 'ACTIVE' | 'DISABLED';
  hasActiveHere: boolean;
  hasActiveElsewhere: boolean;
}): AdminStatusAction {
  if (input.requested === 'DISABLED') return input.hasActiveHere ? 'DEACTIVATE' : 'NONE';
  if (input.hasActiveHere) return 'NONE';
  return input.hasActiveElsewhere ? 'BLOCKED_BY_OTHER_TENANT' : 'REACTIVATE';
}

/**
 * Estado de la cuenta al reactivar: `ACTIVE` si ya tiene contraseña; si nunca
 * activó, vuelve a `PENDING_ACTIVATION` y el superadmin le reenvía la invitación.
 */
export function statusOnReactivation(hasPassword: boolean): 'ACTIVE' | 'PENDING_ACTIVATION' {
  return hasPassword ? 'ACTIVE' : 'PENDING_ACTIVATION';
}

/**
 * Convierte la fila del repositorio en el `TenantDetail` del contrato.
 * @param studentCount estudiantes del schema; el servicio pasa 0 si no está ACTIVE.
 * @param logoUrl URL ya firmada del logo; `null` si el colegio no tiene.
 */
export function toTenantDetail(
  tenant: TenantWithDetail,
  studentCount: number,
  logoUrl: string | null,
): TenantDetail {
  return {
    ...toTenantSummary(tenant, logoUrl),
    neighborhood: { id: tenant.neighborhood.id, name: tenant.neighborhood.name },
    principalName: tenant.principalName,
    address: tenant.address,
    phone: tenant.phone,
    email: tenant.email,
    website: tenant.website,
    admins: uniqueAdmins(tenant.memberships),
    studentCount,
    schemaVersion: tenant.schemaVersion,
    // El mensaje solo tiene sentido mientras el colegio está en ERROR; si quedó
    // uno viejo de un intento anterior, no lo mostramos.
    provisioningError: tenant.status === 'ERROR' ? tenant.provisioningError : null,
  };
}

/** Valores actuales de lo que se puede editar de un colegio. */
export type EditableTenantData = Pick<
  TenantWithDetail,
  'name' | 'principalName' | 'address' | 'phone' | 'email' | 'website'
> & { neighborhood: { id: number } };

/**
 * Se queda solo con los campos que llegaron y de verdad son distintos a lo
 * guardado. Así no se escribe ni se audita cuando el formulario se guarda sin
 * tocar nada. `undefined` es "no lo mandaron"; `null` es "bórralo".
 */
export function changedTenantFields(
  current: EditableTenantData,
  input: UpdateTenantRequest,
): UpdateTenantRequest {
  const before: Required<UpdateTenantRequest> = {
    name: current.name,
    neighborhoodId: current.neighborhood.id,
    principalName: current.principalName,
    address: current.address,
    phone: current.phone,
    email: current.email,
    website: current.website,
  };
  const fields = Object.keys(before) as (keyof UpdateTenantRequest)[];
  return Object.fromEntries(
    fields
      .filter((field) => input[field] !== undefined && input[field] !== before[field])
      .map((field) => [field, input[field]]),
  );
}

/** Qué hacer cuando el superadmin pide activar o desactivar un colegio. */
export type TenantStatusAction = 'CHANGE' | 'NONE' | 'CONFLICT';

/**
 * Solo se pasa entre `ACTIVE` e `INACTIVE`. Pedir el estado que ya tiene no
 * cambia nada. En `PROVISIONING` o `ERROR` el schema puede estar a medias, así
 * que activar o desactivar se rechaza (eso lo resuelve el reintento).
 */
export function decideTenantStatusAction(
  current: TenantStatus,
  requested: 'ACTIVE' | 'INACTIVE',
): TenantStatusAction {
  if (current === requested) return 'NONE';
  return current === 'ACTIVE' || current === 'INACTIVE' ? 'CHANGE' : 'CONFLICT';
}

/** Datos del colegio para el estudiante, tal como los trae el repositorio. */
export interface SchoolInfoRow {
  name: string;
  principalName: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  logoKey: string | null;
  neighborhood: { id: number; name: string };
}

/**
 * Convierte la fila del repositorio en el `SchoolInfo` del contrato.
 * Arma el objeto campo por campo para que no salga la clave del logo ni nada
 * que se agregue luego a la fila.
 * @param logoUrl URL ya firmada del logo, o `null` si no tiene.
 */
export function toSchoolInfo(school: SchoolInfoRow, logoUrl: string | null): SchoolInfo {
  return {
    name: school.name,
    principalName: school.principalName,
    address: school.address,
    neighborhood: { id: school.neighborhood.id, name: school.neighborhood.name },
    phone: school.phone,
    email: school.email,
    website: school.website,
    logoUrl,
  };
}

/** La fila de `SchoolInfoRow` con lo que además ve el admin del colegio. */
export interface MySchoolRow extends SchoolInfoRow {
  daneCode: string;
  status: TenantStatus;
  createdAt: Date;
  neighborhood: { id: number; name: string; locality: { id: number; name: string } };
}

/**
 * Convierte la fila del repositorio en el `MySchool` del contrato: lo mismo que
 * ve el estudiante más los datos oficiales del colegio.
 * @param logoUrl URL ya firmada del logo, o `null` si no tiene.
 */
export function toMySchool(school: MySchoolRow, logoUrl: string | null): MySchool {
  const { locality } = school.neighborhood;
  return {
    ...toSchoolInfo(school, logoUrl),
    daneCode: school.daneCode,
    status: school.status,
    locality: { id: locality.id, name: locality.name },
    createdAt: school.createdAt.toISOString(),
  };
}
