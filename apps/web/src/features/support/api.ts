import type { ContextualAccessSession, OpenContextualAccessRequest } from '@nexoedu/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';

/**
 * Abre el acceso contextual a un colegio (`POST /tenants/:id/contextual-access`).
 *
 * @param tenantId Id del colegio.
 * @throws {ApiError} 400 si el motivo no es válido; 404 si el colegio no existe;
 * 409 si no está activo.
 */
export function useOpenSupportAccess(tenantId: string) {
  return useMutation({
    mutationFn: (request: OpenContextualAccessRequest) =>
      apiFetch<ContextualAccessSession>(
        `/tenants/${encodeURIComponent(tenantId)}/contextual-access`,
        { method: 'POST', json: request },
      ),
  });
}

/**
 * Cierra el acceso contextual (`DELETE /contextual-access`).
 *
 * @throws {ApiError} Si la API responde con un error.
 */
export function closeSupportAccess(): Promise<void> {
  return apiFetch<void>('/contextual-access', { method: 'DELETE' });
}
