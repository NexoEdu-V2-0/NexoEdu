import type { CreateTenantRequest, PageResult, TenantDetail, TenantSummary } from '@nexoedu/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';
import { provisioningRefetchInterval, toTenantListQuery } from './tenants.rules';
import type { TenantListParams } from './types';

/**
 * Registra un colegio. La API responde 202 con el colegio en `PROVISIONING`
 * mientras crea su schema por detrás.
 *
 * @param request Datos del formulario ya validados con `createTenantSchema`.
 * @returns El resumen del colegio recién creado.
 * @throws {ApiError} Cuando la API rechaza el alta (por ejemplo 409 si el DANE ya existe).
 */
export async function createTenant(request: CreateTenantRequest): Promise<TenantSummary> {
  return apiFetch<TenantSummary>('/tenants', { method: 'POST', json: request });
}

/**
 * Hook para el alta de colegio con TanStack Query. Al terminar invalida la
 * lista de colegios para que aparezca el nuevo.
 *
 * @returns La mutación; se usa con `mutate(request)` o `mutateAsync(request)`.
 */
export function useCreateTenant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createTenant,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tenants'] }),
  });
}

/**
 * Trae una página de colegios (`GET /tenants`), con búsqueda y filtros.
 *
 * @param params Página, tamaño, búsqueda, estado y localidad.
 * @returns La página pedida y el total.
 * @throws {ApiError} Si la API responde con un error.
 */
export async function fetchTenants(params: TenantListParams): Promise<PageResult<TenantSummary>> {
  return apiFetch<PageResult<TenantSummary>>(`/tenants?${toTenantListQuery(params)}`);
}

/**
 * Trae el detalle de un colegio (`GET /tenants/:id`).
 *
 * @param id Id del colegio.
 * @throws {ApiError} 404 si el colegio no existe.
 */
export async function fetchTenant(id: string): Promise<TenantDetail> {
  return apiFetch<TenantDetail>(`/tenants/${encodeURIComponent(id)}`);
}

/**
 * Vuelve a lanzar la preparación de un colegio que quedó en `ERROR`
 * (`POST /tenants/:id/retry-provisioning`, responde 202).
 *
 * @param id Id del colegio.
 * @returns El colegio otra vez en `PROVISIONING`.
 * @throws {ApiError} 409 si el colegio no está en `ERROR`.
 */
export async function retryProvisioning(id: string): Promise<TenantSummary> {
  return apiFetch<TenantSummary>(`/tenants/${encodeURIComponent(id)}/retry-provisioning`, {
    method: 'POST',
  });
}

/**
 * Hook de la lista de colegios. Mientras llega la página nueva deja ver la
 * anterior, así la tabla no parpadea al cambiar de página o de filtro.
 *
 * @param params Filtros; también forman la llave de caché `['tenants', params]`.
 */
export function useTenants(params: TenantListParams) {
  return useQuery({
    queryKey: ['tenants', params],
    queryFn: () => fetchTenants(params),
    placeholderData: keepPreviousData,
  });
}

/**
 * Hook del detalle de un colegio. Se refresca solo cada 3 s mientras el
 * colegio está en `PROVISIONING`.
 *
 * @param id Id del colegio; llave de caché `['tenant', id]`.
 */
export function useTenant(id: string) {
  return useQuery({
    queryKey: ['tenant', id],
    queryFn: () => fetchTenant(id),
    refetchInterval: (query) => provisioningRefetchInterval(query.state.data?.status),
  });
}

/**
 * Hook del botón "Reintentar". Al terminar invalida el detalle (para que
 * vuelva a refrescarse mientras se prepara) y la lista.
 */
export function useRetryProvisioning() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: retryProvisioning,
    onSuccess: async (tenant) => {
      await queryClient.invalidateQueries({ queryKey: ['tenant', tenant.id] });
      await queryClient.invalidateQueries({ queryKey: ['tenants'] });
    },
  });
}
