import type { SchoolLogo } from '@nexoedu/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';

// La URL del logo viene firmada y vence a la hora: se pide otra antes de eso.
const REFRESH_MS = 30 * 60 * 1000;

// El colegio va en la llave para no mostrar el logo anterior al cambiar de cuenta.
const logoKey = (tenantId: string | null) => ['school-logo', tenantId];

/**
 * Logo del colegio de la sesión (`GET /school/logo`).
 *
 * @param tenantId Colegio de la sesión; con `null` (superadmin) no pide nada.
 */
export function useSchoolLogo(tenantId: string | null) {
  return useQuery({
    queryKey: logoKey(tenantId),
    queryFn: () => apiFetch<SchoolLogo>('/school/logo'),
    enabled: tenantId !== null,
    staleTime: REFRESH_MS,
    refetchInterval: REFRESH_MS,
  });
}

/**
 * Sube el logo (`PUT /school/logo`) y lo deja en caché, así el menú cambia enseguida.
 *
 * @param tenantId Colegio de la sesión.
 * @throws {ApiError} 400 si no es una imagen válida; 413 si pesa más de 2 MB.
 */
export function useUploadSchoolLogo(tenantId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.append('image', file);
      return apiFetch<SchoolLogo>('/school/logo', { method: 'PUT', body });
    },
    onSuccess: (logo) => queryClient.setQueryData(logoKey(tenantId), logo),
  });
}
