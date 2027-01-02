import type {
  AdvanceCampaignStageRequest,
  CampaignCategory,
  CampaignDetail,
  CampaignDocumentFilter,
  CampaignDocumentReview,
  CampaignFollowUp,
  CampaignInput,
  CampaignOrigin,
  CampaignPatch,
  CampaignReminderResponse,
  DistrictCampaignInput,
  DistrictCampaignPatch,
  PageResult,
  ReviewCampaignDocumentRequest,
  SchoolDistrictCampaign,
  TenantSummary,
} from '@nexoedu/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchTenants } from '@/features/tenants/api';
import { apiBlob, apiDownload, apiFetch } from '@/lib/api/client';
import { campaignsEndpoint, CAMPAIGNS_PAGE_SIZE } from './campaigns.rules';
import type { DocumentFormValue } from './document.rules';
import type { FollowUpFilters } from './follow-up.rules';

// El máximo que acepta la API por página.
const MAX_PAGE_SIZE = 100;

/** Junta todas las páginas de una lista de la API. */
async function fetchAllPages<T>(fetchPage: (page: number) => Promise<PageResult<T>>): Promise<T[]> {
  const first = await fetchPage(1);
  const items = [...first.items];
  for (let page = 2; items.length < first.total; page += 1) {
    const next = await fetchPage(page);
    if (next.items.length === 0) break;
    items.push(...next.items);
  }
  return items;
}

/**
 * Trae todas las campañas del origen (`GET /campaigns` o `/district-campaigns`).
 *
 * La API no filtra por estado ni entrega el conteo de abiertas, y la pantalla
 * necesita las dos cosas. Como un colegio tiene pocas campañas (tope de 20
 * abiertas), casi siempre es una sola petición y se filtra aquí.
 */
export function useCampaigns(origin: CampaignOrigin) {
  return useQuery({
    queryKey: ['campaigns', origin, 'list'],
    queryFn: () =>
      fetchAllPages((page) =>
        apiFetch<PageResult<CampaignDetail>>(
          `${campaignsEndpoint(origin)}?page=${page}&pageSize=${MAX_PAGE_SIZE}`,
        ),
      ),
  });
}

/** Trae una campaña. No hace la petición si no hay id. */
export function useCampaign(origin: CampaignOrigin, id: string) {
  return useQuery({
    queryKey: ['campaigns', origin, 'detail', id],
    queryFn: () =>
      apiFetch<CampaignDetail>(`${campaignsEndpoint(origin)}/${encodeURIComponent(id)}`),
    enabled: id.length > 0,
  });
}

/**
 * Sube la portada (`PUT /campaigns/:id/image`). Recibe el id porque en un alta
 * la campaña se acaba de crear.
 *
 * @throws {ApiError} 400 si no es una imagen válida; 413 si pesa más de 2 MB.
 */
export function useUploadCampaignImage(origin: CampaignOrigin) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => {
      const body = new FormData();
      body.append('image', file);
      return apiFetch<CampaignDetail>(
        `${campaignsEndpoint(origin)}/${encodeURIComponent(id)}/image`,
        { method: 'PUT', body },
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['campaigns'] }),
  });
}

const followUpPath = (origin: CampaignOrigin, id: string) =>
  `/campaigns/${origin}/${encodeURIComponent(id)}/follow-up`;

/** Cifras y estudiantes del seguimiento. Mientras llega otra página deja ver la anterior. */
export function useCampaignFollowUp(
  origin: CampaignOrigin,
  id: string,
  { state, page, pageSize }: FollowUpFilters,
) {
  return useQuery({
    queryKey: ['campaigns', origin, 'follow-up', id, state, page, pageSize],
    queryFn: () => {
      const query = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        ...(state ? { state } : {}),
      });
      return apiFetch<CampaignFollowUp>(`${followUpPath(origin, id)}?${query}`);
    },
    placeholderData: keepPreviousData,
  });
}

/** Descarga el seguimiento en Excel con el mismo filtro de la tabla. */
export function downloadFollowUpXlsx(
  origin: CampaignOrigin,
  id: string,
  state: FollowUpFilters['state'],
): Promise<void> {
  const query = state ? `?state=${state}` : '';
  return apiDownload(`${followUpPath(origin, id)}.xlsx${query}`, 'seguimiento.xlsx');
}

/**
 * Envía el recordatorio a quienes faltan (`POST /campaigns/:origin/:id/remind`).
 *
 * @throws {ApiError} 409 `REMINDER_TOO_SOON` si ya se envió uno en las últimas 24 horas.
 */
export function useRemindCampaign(origin: CampaignOrigin, id: string) {
  return useMutation({
    mutationFn: () =>
      apiFetch<CampaignReminderResponse>(`/campaigns/${origin}/${encodeURIComponent(id)}/remind`, {
        method: 'POST',
      }),
  });
}

/** Todos los colegios: para el alcance de una campaña distrital y el filtro de la auditoría. */
export function useScopeTenants(enabled: boolean) {
  return useQuery({
    queryKey: ['tenants', 'all'],
    queryFn: () =>
      fetchAllPages<TenantSummary>((page) => fetchTenants({ page, pageSize: MAX_PAGE_SIZE })),
    enabled,
  });
}

/**
 * Crea una campaña y refresca lo que dependa de las campañas.
 *
 * @throws {ApiError} 409 `CAMPAIGN_LIMIT_REACHED` si el colegio ya tiene 20 abiertas.
 */
export function useCreateCampaign(origin: CampaignOrigin) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CampaignInput | DistrictCampaignInput) =>
      apiFetch<CampaignDetail>(campaignsEndpoint(origin), { method: 'POST', json: input }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['campaigns'] }),
  });
}

/**
 * Edita, extiende o reabre una campaña. Recibe una lista de cambios porque la
 * API no acepta mover el cierre junto con los criterios; se mandan en orden.
 *
 * @throws {ApiError} 409 si ya empezó, si es Graduados o si se llegó al tope al reabrir.
 */
export function useUpdateCampaign(origin: CampaignOrigin, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patches: (CampaignPatch | DistrictCampaignPatch)[]) => {
      for (const patch of patches) {
        await apiFetch<CampaignDetail>(`${campaignsEndpoint(origin)}/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          json: patch,
        });
      }
    },
    // También si falla: el primer cambio pudo quedar guardado.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['campaigns'] }),
  });
}

/**
 * Pasa a la etapa siguiente y avisa a los inscritos (`POST /campaigns/:id/stages/advance`).
 *
 * @throws {ApiError} 409 `CAMPAIGN_STAGE_CONFLICT` si otra persona ya la avanzó.
 */
export function useAdvanceStage(origin: CampaignOrigin, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AdvanceCampaignStageRequest) =>
      apiFetch<CampaignDetail>(
        `${campaignsEndpoint(origin)}/${encodeURIComponent(id)}/stages/advance`,
        { method: 'POST', json: input },
      ),
    // También si falla: si otra persona la avanzó, hay que mostrar la etapa de verdad.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['campaigns'] }),
  });
}

/**
 * Elimina un borrador (`DELETE /campaigns/:id`).
 *
 * @throws {ApiError} 409 `CAMPAIGN_NOT_DRAFT` si alguien ya lo publicó.
 */
export function useDiscardCampaign(origin: CampaignOrigin, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<void>(`${campaignsEndpoint(origin)}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    // Solo las listas: volver a pedir el detalle borrado daría un 404 en pantalla.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['campaigns', origin, 'list'] }),
  });
}

const documentPath = (id: string) => `/campaigns/${encodeURIComponent(id)}/document`;
const submissionPath = (id: string, studentId: string) =>
  `${documentPath(id)}/submissions/${encodeURIComponent(studentId)}`;

/**
 * Pone, cambia o quita el documento de una campaña de la institución. Sin archivo
 * nuevo, la API conserva el que ya tenía.
 *
 * @throws {ApiError} 409 `CAMPAIGN_DOCUMENT_CONFLICT` si ya hay estudiantes que lo devolvieron.
 */
export function useSaveCampaignDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, document }: { id: string; document: DocumentFormValue }) => {
      if (!document.enabled) {
        await apiFetch<void>(documentPath(id), { method: 'DELETE' });
        return;
      }
      const body = new FormData();
      body.append('name', document.name);
      body.append('instructions', document.instructions);
      body.append('mustReturn', String(document.mustReturn));
      body.append('dueDate', document.dueDate);
      if (document.file) body.append('file', document.file);
      await apiFetch<CampaignDetail>(documentPath(id), { method: 'PUT', body });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['campaigns'] }),
  });
}

/** Descarga el PDF que dejó la institución. */
export function downloadCampaignDocument(id: string): Promise<void> {
  return apiDownload(`${documentPath(id)}/file`, 'documento.pdf');
}

/** Inscritos y en qué va el documento de cada uno. */
export function useDocumentReview(
  id: string,
  status: CampaignDocumentFilter | '',
  page: number,
  pageSize: number,
) {
  return useQuery({
    queryKey: ['campaigns', 'document', id, 'list', status, page, pageSize],
    queryFn: () => {
      const query = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        ...(status ? { status } : {}),
      });
      return apiFetch<CampaignDocumentReview>(`${documentPath(id)}/submissions?${query}`);
    },
    placeholderData: keepPreviousData,
  });
}

/** La foto que subió un estudiante, para verla en pantalla. */
export function useSubmissionPhoto(id: string, studentId: string) {
  return useQuery({
    queryKey: ['campaigns', 'document', id, 'photo', studentId],
    queryFn: () => apiBlob(`${submissionPath(id, studentId)}/file`),
    // Es un documento de un menor: no se queda en memoria al cerrar, y cada
    // apertura queda en la auditoría, así que tampoco se pide de más.
    gcTime: 0,
    staleTime: Infinity,
  });
}

/** Descarga lo que subió un estudiante. */
export function downloadSubmission(id: string, studentId: string): Promise<void> {
  return apiDownload(`${submissionPath(id, studentId)}/file`, 'documento');
}

/**
 * Aprueba o devuelve el documento de un estudiante.
 *
 * @throws {ApiError} 409 `CAMPAIGN_DOCUMENT_CONFLICT` si ya cambió de estado.
 */
export function useReviewSubmission(id: string, studentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ReviewCampaignDocumentRequest) =>
      apiFetch<void>(`${submissionPath(id, studentId)}/review`, { method: 'POST', json: input }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ['campaigns', 'document', id, 'list'] }),
  });
}

const SCHOOL_DISTRICT_PATH = '/school/district-campaigns';

/** Una página de las distritales que alcanzan al colegio del admin. */
export function useSchoolDistrictCampaigns(page: number, category: CampaignCategory | '') {
  return useQuery({
    queryKey: ['campaigns', 'school-district', 'list', page, category],
    queryFn: () => {
      const query = new URLSearchParams({
        page: String(page),
        pageSize: String(CAMPAIGNS_PAGE_SIZE),
        ...(category ? { category } : {}),
      });
      return apiFetch<PageResult<SchoolDistrictCampaign>>(`${SCHOOL_DISTRICT_PATH}?${query}`);
    },
    placeholderData: keepPreviousData,
  });
}

/** Una distrital con el avance del colegio. */
export function useSchoolDistrictCampaign(id: string) {
  return useQuery({
    queryKey: ['campaigns', 'school-district', 'detail', id],
    queryFn: () =>
      apiFetch<SchoolDistrictCampaign>(`${SCHOOL_DISTRICT_PATH}/${encodeURIComponent(id)}`),
  });
}

/** Estudiantes del colegio en una distrital, con sus cifras. */
export function useSchoolDistrictFollowUp(id: string, { state, page, pageSize }: FollowUpFilters) {
  return useQuery({
    queryKey: ['campaigns', 'school-district', 'follow-up', id, state, page, pageSize],
    queryFn: () => {
      const query = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        ...(state ? { state } : {}),
      });
      return apiFetch<CampaignFollowUp>(
        `${SCHOOL_DISTRICT_PATH}/${encodeURIComponent(id)}/follow-up?${query}`,
      );
    },
    placeholderData: keepPreviousData,
  });
}
