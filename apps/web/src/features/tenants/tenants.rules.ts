import {
  TenantStatus,
  type TenantDetail,
  type UpdateTenantRequest,
  type UserStatus,
} from '@nexoedu/shared';
import { DEFAULT_PAGE_SIZE, parsePageSize } from '@/components/ui/data-table.rules';
import type { TenantListParams } from './types';

/** Cada cuánto refrescamos el detalle mientras el colegio se está preparando. */
export const PROVISIONING_REFETCH_MS = 3000;

/** Texto en español de cada estado, para el chip y el filtro. */
export const TENANT_STATUS_LABELS: Record<TenantStatus, string> = {
  PROVISIONING: 'Preparando',
  ACTIVE: 'Activa',
  ERROR: 'Con error',
  INACTIVE: 'Inactiva',
};

/**
 * Decide si el detalle de un colegio se debe refrescar solo.
 *
 * Mientras está en `PROVISIONING` el schema se crea por detrás y el estado
 * cambia sin que la persona haga nada; en cualquier otro estado ya no hay nada
 * que esperar.
 *
 * @param status Estado actual del colegio, o `undefined` si aún no cargó.
 * @returns Milisegundos entre refrescos, o `false` para no refrescar.
 */
export function provisioningRefetchInterval(status: TenantStatus | undefined): number | false {
  return status === TenantStatus.PROVISIONING ? PROVISIONING_REFETCH_MS : false;
}

/**
 * Arma los filtros de la lista a partir de la URL (`?page=2&status=ERROR…`).
 *
 * La URL la puede escribir cualquiera, así que lo que no tenga sentido (una
 * página negativa, un estado que no existe) se ignora en vez de mandarlo a la API.
 *
 * @param search Parámetros de la URL actual.
 * @returns Filtros listos para `useTenants`.
 */
export function parseTenantListParams(search: URLSearchParams): TenantListParams {
  const params: TenantListParams = {
    page: toPositiveInt(search.get('page')) ?? 1,
    pageSize: parsePageSize(search),
  };

  const text = search.get('search')?.trim();
  if (text) params.search = text;

  const status = search.get('status');
  if (isTenantStatus(status)) params.status = status;

  const localityId = toPositiveInt(search.get('localityId'));
  if (localityId) params.localityId = localityId;

  return params;
}

/**
 * Cambia uno o varios filtros de la URL y vuelve a la página 1, porque con
 * otros filtros la página en la que estaba puede ya no existir.
 *
 * @param current Parámetros de la URL actual (no se modifican).
 * @param changes Filtro → valor nuevo; `null` o `''` lo quita.
 * @returns Parámetros nuevos para `setSearchParams`.
 */
export function updateListSearch(
  current: URLSearchParams,
  changes: Record<string, string | null>,
): URLSearchParams {
  const next = new URLSearchParams(current);
  next.delete('page');
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return next;
}

/**
 * Cambia la página en la URL y deja los filtros como están.
 *
 * @param current Parámetros de la URL actual (no se modifican).
 * @param page Página nueva.
 */
export function updateListPage(current: URLSearchParams, page: number): URLSearchParams {
  const next = new URLSearchParams(current);
  next.set('page', String(page));
  return next;
}

/**
 * Cambia cuántos elementos se ven y vuelve a la página 1. El tamaño de siempre
 * no se escribe en la URL.
 *
 * @param current Parámetros de la URL actual (no se modifican).
 * @param pageSize Cantidad nueva por página.
 */
export function updateListPageSize(current: URLSearchParams, pageSize: number): URLSearchParams {
  return updateListSearch(current, {
    pageSize: pageSize === DEFAULT_PAGE_SIZE ? null : String(pageSize),
  });
}

/**
 * Arma el query string de `GET /tenants` con los filtros que tienen valor.
 *
 * @param params Filtros de la lista.
 * @returns Texto listo para poner después de `?`, por ejemplo `page=1&pageSize=20&status=ERROR`.
 */
export function toTenantListQuery(params: TenantListParams): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  return query.toString();
}

/**
 * Número de páginas para un total; al menos 1 para que el paginador diga "1 de 1".
 *
 * @param total Total de elementos que reporta la API.
 * @param pageSize Elementos por página.
 */
export function totalPages(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/**
 * Fecha corta en español con la zona de Bogotá (la API manda UTC).
 *
 * @param iso Fecha en ISO 8601.
 */
export function formatTenantDate(iso: string): string {
  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeZone: 'America/Bogota',
  }).format(new Date(iso));
}

function toPositiveInt(value: string | null): number | undefined {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
}

function isTenantStatus(value: string | null): value is TenantStatus {
  return value !== null && Object.values<string>(TenantStatus).includes(value);
}

/** Acción que el superadmin puede hacer sobre un administrador de colegio. */
export type TenantAdminAction = 'resend' | 'deactivate' | 'activate';

/**
 * Qué acciones se ofrecen para un admin según su estado (vista ColAdmins):
 * - Activo: solo desactivar.
 * - Pendiente de activación: reenviar la invitación o desactivar.
 * - Desactivado: activar.
 *
 * Reenviar a una cuenta ya activa respondería 410, por eso no se ofrece.
 *
 * @param status Estado de la cuenta del admin.
 * @returns Las acciones en el orden en que se muestran.
 */
export function tenantAdminActions(status: UserStatus): TenantAdminAction[] {
  if (status === 'ACTIVE') return ['deactivate'];
  if (status === 'PENDING_ACTIVATION') return ['resend', 'deactivate'];
  return ['activate'];
}

/** Lo que se edita en "Editar datos del colegio"; un dato vacío va como `''`. */
export interface SchoolFormValues {
  name: string;
  neighborhoodId: number;
  principalName: string;
  address: string;
  phone: string;
  email: string;
  website: string;
}

/** Valores con los que abre el diálogo de edición. */
export function toSchoolForm(school: TenantDetail): SchoolFormValues {
  return {
    name: school.name,
    neighborhoodId: school.neighborhood.id,
    principalName: school.principalName ?? '',
    address: school.address ?? '',
    phone: school.phone ?? '',
    email: school.email ?? '',
    website: school.website ?? '',
  };
}

/**
 * Arma el cuerpo de `PATCH /tenants/:id` con solo lo que cambió. Un dato de
 * contacto vacío va como `null`, que es como la API lo borra.
 *
 * @returns Los cambios, o `null` si no hay ninguno.
 */
export function buildSchoolUpdate(
  school: TenantDetail,
  values: SchoolFormValues,
): UpdateTenantRequest | null {
  const changes: UpdateTenantRequest = {};
  if (values.name !== school.name) changes.name = values.name;
  if (values.neighborhoodId !== school.neighborhood.id) {
    changes.neighborhoodId = values.neighborhoodId;
  }
  for (const field of ['principalName', 'address', 'phone', 'email', 'website'] as const) {
    const value = values[field] || null;
    if (value !== school[field]) changes[field] = value;
  }
  return Object.keys(changes).length > 0 ? changes : null;
}

/** Si lo escrito es el nombre del colegio; solo se perdonan los espacios de los lados. */
export function confirmsSchoolName(text: string, name: string): boolean {
  return text.trim() === name.trim();
}
