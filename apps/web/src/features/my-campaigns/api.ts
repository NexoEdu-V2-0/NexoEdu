import type {
  CampaignDataUpdate,
  MyCampaignCard,
  MyCampaignDocument,
  MyEnrollment,
} from '@nexoedu/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDownload, apiFetch } from '@/lib/api/client';

const LIST_KEY = ['me', 'campaigns'];

const campaignPath = ({ origin, id }: Pick<MyCampaignCard, 'origin' | 'id'>) =>
  `/me/campaigns/${origin}/${encodeURIComponent(id)}`;

/** Campañas abiertas que el estudiante de la sesión puede ver (`GET /me/campaigns`). */
export function useMyCampaigns() {
  return useQuery({
    queryKey: LIST_KEY,
    queryFn: () => apiFetch<MyCampaignCard[]>('/me/campaigns'),
  });
}

/** Todas las inscripciones del estudiante, también las cerradas (`GET /me/campaigns/enrollments`). */
export function useMyEnrollments() {
  return useQuery({
    // Cuelga de LIST_KEY: inscribirse o guardar los datos también la refresca.
    queryKey: [...LIST_KEY, 'enrollments'],
    queryFn: () => apiFetch<MyEnrollment[]>('/me/campaigns/enrollments'),
  });
}

/**
 * Inscribe al estudiante (`POST /me/campaigns/:origin/:id/enroll`). Repetirlo no
 * hace daño: la API devuelve la misma inscripción.
 *
 * @throws {ApiError} 404 si la campaña cerró o ya no cumple los requisitos.
 */
export function useEnroll() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (campaign: MyCampaignCard) =>
      apiFetch<MyCampaignCard>(`${campaignPath(campaign)}/enroll`, { method: 'POST' }),
    // También si falla: la campaña pudo cerrar mientras la página estaba abierta.
    onSettled: () => queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
}

/**
 * Guarda o confirma los datos que pide la campaña (`PUT /me/campaigns/:origin/:id/data`).
 *
 * @throws {ApiError} 400 con el error de cada campo; 404 si la campaña ya cerró.
 */
export function useUpdateCampaignData(campaign: MyCampaignCard) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CampaignDataUpdate) =>
      apiFetch<MyCampaignCard>(`${campaignPath(campaign)}/data`, { method: 'PUT', json: data }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: LIST_KEY }),
        // El perfil muestra los mismos datos.
        queryClient.invalidateQueries({ queryKey: ['students', 'me'] }),
      ]),
  });
}

/** Descarga el PDF de la institución (`template`) o lo que subió el estudiante (`mine`). */
export function downloadMyDocument(
  enrollment: MyEnrollment,
  which: 'template' | 'mine',
): Promise<void> {
  const file = which === 'template' ? 'file' : 'submission/file';
  return apiDownload(`${campaignPath(enrollment)}/document/${file}`, 'documento');
}

/**
 * Envía el documento a la institución (`PUT /me/campaigns/INSTITUTIONAL/:id/document/submission`).
 *
 * @throws {ApiError} 400 si no es PDF ni foto; 409 si ya no se puede enviar.
 */
export function useSubmitDocument(enrollment: MyEnrollment) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.append('file', file);
      return apiFetch<MyCampaignDocument>(`${campaignPath(enrollment)}/document/submission`, {
        method: 'PUT',
        body,
      });
    },
    // También si falla: pudo vencer la fecha con la página abierta.
    onSettled: () => queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
}
