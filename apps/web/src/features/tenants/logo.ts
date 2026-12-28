// TODO(backend-logo): cuando `logoUrl` llegue a `TenantSummary` en @nexoedu/shared,
// borrar `WithLogo` y la detección. Contrato en docs/context/backend-logo-colegio.md.
import type { SchoolLogo } from '@nexoedu/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';
import { useTenants } from './api';

/** Un colegio con el logo que la API todavía no está obligada a mandar. */
export type WithLogo<T> = T & { logoUrl?: string | null };

/**
 * Si la API ya maneja logos para el superadmin. Mientras no mande `logoUrl`, la web
 * no ofrece subirlo: el botón terminaría en 404.
 */
export function hasLogoSupport(school: object): boolean {
  return 'logoUrl' in school;
}

/**
 * Lo mismo, para el alta, donde aún no hay colegio: se mira uno cualquiera de la lista.
 * Sin ningún colegio responde `false` y el logo se sube después, al editar.
 */
export function useLogoSupport(): boolean {
  const { data } = useTenants({ page: 1, pageSize: 1 });
  return data?.items.some(hasLogoSupport) ?? false;
}

/**
 * Sube el logo de un colegio (`PUT /tenants/:id/logo`, superadmin) y refresca el
 * detalle y la lista.
 *
 * @throws {ApiError} 400 si no es una imagen válida; 413 si pesa demasiado.
 */
export function useUploadTenantLogo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ tenantId, file }: { tenantId: string; file: File }) => {
      const body = new FormData();
      body.append('image', file);
      return apiFetch<SchoolLogo>(`/tenants/${encodeURIComponent(tenantId)}/logo`, {
        method: 'PUT',
        body,
      });
    },
    onSuccess: (_logo, { tenantId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['tenant', tenantId] }),
        queryClient.invalidateQueries({ queryKey: ['tenants'] }),
      ]),
  });
}
