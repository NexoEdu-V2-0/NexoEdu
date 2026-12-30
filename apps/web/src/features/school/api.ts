import type { SchoolInfo, SchoolLogo } from '@nexoedu/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchTenant } from '@/features/tenants/api';
import { apiFetch, ApiError } from '@/lib/api/client';
import type { MySchool, UpdateSchoolContactRequest } from './types';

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

/**
 * Datos del colegio del estudiante (`GET /school`), con el logo incluido.
 *
 * @param tenantId Colegio de la sesión; va en la llave para no mostrar otro colegio.
 */
export function useSchoolInfo(tenantId: string | null) {
  return useQuery({
    queryKey: ['school-info', tenantId],
    queryFn: () => apiFetch<SchoolInfo>('/school'),
    // La respuesta trae la URL firmada del logo, que vence.
    staleTime: REFRESH_MS,
    refetchInterval: REFRESH_MS,
  });
}

const schoolKey = (tenantId: string | null) => ['my-school', tenantId];

/**
 * Datos del colegio para "Mi institución".
 *
 * En modo soporte salen de `GET /tenants/:id`, que el superadmin ya puede leer.
 * Para el admin se piden a `GET /school`, que hoy solo admite estudiantes: el
 * 403 se toma como "todavía no disponible" y devuelve `null`.
 *
 * @param tenantId Colegio que se está viendo.
 * @param inSupport Si quien mira es el superadmin en modo soporte.
 */
export function useMySchool(tenantId: string | null, inSupport: boolean) {
  return useQuery({
    queryKey: schoolKey(tenantId),
    queryFn: async (): Promise<MySchool | null> => {
      if (inSupport) return fetchTenant(tenantId as string);
      try {
        return await apiFetch<MySchool>('/school');
      } catch (error) {
        // TODO(backend-mi-colegio): quitar cuando la API admita al admin (DEBT.md).
        if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
          return null;
        }
        throw error;
      }
    },
    enabled: tenantId !== null,
  });
}

/**
 * Guarda los datos de contacto (`PATCH /school`, propuesto).
 *
 * @param tenantId Colegio de la sesión.
 * @throws {ApiError} 400 si algún dato no pasa la validación.
 */
export function useUpdateSchoolContact(tenantId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: UpdateSchoolContactRequest) =>
      apiFetch<MySchool>('/school', { method: 'PATCH', json: changes }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: schoolKey(tenantId) }),
  });
}
