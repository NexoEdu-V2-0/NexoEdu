import { TenantStatus, type CreateTenantRequest, type TenantSummary } from '@nexoedu/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';

/**
 * Registra un colegio. La API responde 202 con el colegio en `PROVISIONING`
 * mientras crea su schema por detrás.
 *
 * @param request Datos del formulario ya validados con `createTenantSchema`.
 * @returns El resumen del colegio recién creado.
 * @throws {ApiError} Cuando la API rechaza el alta (por ejemplo 409 si el DANE ya existe).
 */
export async function createTenant(request: CreateTenantRequest): Promise<TenantSummary> {
  // TODO(T1.8): usar POST /tenants real:
  // return apiFetch<TenantSummary>('/tenants', { method: 'POST', json: request });
  // Mientras Daniel termina el endpoint, devolvemos lo mismo que respondería la API.
  return {
    id: crypto.randomUUID(),
    name: request.name,
    daneCode: request.daneCode,
    status: TenantStatus.PROVISIONING,
    locality: { id: 0, name: 'Pendiente' },
    createdAt: new Date().toISOString(),
  };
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
