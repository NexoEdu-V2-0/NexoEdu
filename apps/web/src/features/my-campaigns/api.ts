import type { CampaignDataUpdate, MyCampaignCard, PageResult } from '@nexoedu/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';
import { toMyCampaignsPage, type MyCampaignsParams } from './my-campaigns.rules';

const LIST_KEY = ['me', 'campaigns'];

const campaignPath = ({ origin, id }: Pick<MyCampaignCard, 'origin' | 'id'>) =>
  `/me/campaigns/${origin}/${encodeURIComponent(id)}`;

/**
 * Una página de las campañas abiertas que ve el estudiante (`GET /me/campaigns`).
 * Mientras llega otra página deja ver la anterior.
 */
export function useMyCampaigns(params: MyCampaignsParams) {
  return useQuery({
    queryKey: [...LIST_KEY, params],
    queryFn: async () => {
      // TODO(campaign-pagination): dejar solo `PageResult<MyCampaignCard>`.
      const response = await apiFetch<MyCampaignCard[] | PageResult<MyCampaignCard>>(
        `/me/campaigns?page=${params.page}&pageSize=${params.pageSize}`,
      );
      return toMyCampaignsPage(response, params);
    },
    placeholderData: keepPreviousData,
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
