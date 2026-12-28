import type {
  CreateExitRequest,
  ExitRequestItem,
  ListExitRequestsQuery,
  MyExitRequestItem,
  MyExitRequestsResponse,
  PageResult,
  RejectExitRequest,
  WithdrawStudentRequest,
} from '@nexoedu/shared';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';

const MINE_KEY = ['exit-requests', 'me'] as const;
const LIST_KEY = ['exit-requests', 'list'] as const;

// Al retirar a alguien cambian su ficha, su historial, la lista de estudiantes y
// las campañas, donde ya no es elegible.
function refreshAfterDecision(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: LIST_KEY }),
    queryClient.invalidateQueries({ queryKey: ['students'] }),
    queryClient.invalidateQueries({ queryKey: ['campaigns'] }),
  ]);
}

/** Hook de "Mis trámites" (`GET /me/exit-requests`): lo pedido y si puede pedir otro. */
export function useMyExitRequests() {
  return useQuery({
    queryKey: MINE_KEY,
    queryFn: () => apiFetch<MyExitRequestsResponse>('/me/exit-requests'),
    // El colegio responde cuando quiera: al entrar siempre se consulta de nuevo.
    staleTime: 0,
  });
}

/**
 * Envía una solicitud (`POST /me/exit-requests`).
 *
 * @throws {ApiError} 400 si faltan datos; 409 si ya hay una pendiente.
 */
export function useCreateExitRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: CreateExitRequest) =>
      apiFetch<MyExitRequestItem>('/me/exit-requests', { method: 'POST', json: request }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: MINE_KEY }),
  });
}

/**
 * Cancela una solicitud propia (`POST /me/exit-requests/:id/cancel`). Refresca
 * aunque falle: el colegio pudo responderla mientras tanto.
 */
export function useCancelExitRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/me/exit-requests/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: MINE_KEY }),
  });
}

/** Hook de las solicitudes del colegio (`GET /exit-requests`), con las pendientes primero. */
export function useExitRequests({ page, pageSize, status }: ListExitRequestsQuery) {
  return useQuery({
    queryKey: [...LIST_KEY, page, pageSize, status],
    queryFn: () => {
      const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (status) query.set('status', status);
      return apiFetch<PageResult<ExitRequestItem>>(`/exit-requests?${query}`);
    },
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
}

/** Acepta una solicitud y retira al estudiante (`POST /exit-requests/:id/accept`). */
export function useAcceptExitRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/exit-requests/${encodeURIComponent(id)}/accept`, { method: 'POST' }),
    onSettled: () => refreshAfterDecision(queryClient),
  });
}

/** Rechaza una solicitud con su respuesta (`POST /exit-requests/:id/reject`). */
export function useRejectExitRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: RejectExitRequest & { id: string }) =>
      apiFetch<void>(`/exit-requests/${encodeURIComponent(id)}/reject`, {
        method: 'POST',
        json: { note } satisfies RejectExitRequest,
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
}

/**
 * Retira a un estudiante sin solicitud previa (`POST /students/:id/withdraw`).
 *
 * @throws {ApiError} 409 si tiene una solicitud pendiente, es egresado o ya está retirado.
 */
export function useWithdrawStudent(studentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: WithdrawStudentRequest) =>
      apiFetch<void>(`/students/${encodeURIComponent(studentId)}/withdraw`, {
        method: 'POST',
        json: request,
      }),
    onSuccess: () => refreshAfterDecision(queryClient),
  });
}
