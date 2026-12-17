import type {
  ConsentRequest,
  ConsentStatus,
  CurrentConsentPolicy,
  UpdateConsentPolicyRequest,
} from '@nexoedu/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';

const POLICY_KEY = ['consents', 'current-policy'] as const;

/**
 * Política vigente del colegio de la sesión (`GET /consents/current-policy`).
 * La usan el estudiante en `/consent` y el admin en `/admin/consent-policy`.
 *
 * @returns La consulta; `data` es la {@link CurrentConsentPolicy}.
 */
export function useCurrentPolicy() {
  return useQuery({
    queryKey: POLICY_KEY,
    queryFn: () => apiFetch<CurrentConsentPolicy>('/consents/current-policy'),
  });
}

/**
 * Estado del estudiante frente a la política (`GET /consents/me`): si le falta
 * aceptarla y si la aceptación la da su acudiente (menor de 18).
 *
 * @returns La consulta; `data` es el {@link ConsentStatus}.
 */
export function useConsentStatus() {
  return useQuery({
    queryKey: ['consents', 'me'],
    queryFn: () => apiFetch<ConsentStatus>('/consents/me'),
  });
}

/**
 * Registra la aceptación (`POST /consents`). Después hay que traer la sesión
 * al día (`renewSession` → `startSession`), porque el `mustConsent` que hay en
 * memoria quedó viejo (guia-frontend.md §2.3).
 *
 * @returns La mutación; `mutateAsync(request)` devuelve el nuevo `ConsentStatus`.
 * @throws {ApiError} 400 si faltan o sobran los datos del acudiente.
 */
export function useGiveConsent() {
  return useMutation({
    mutationFn: (request: ConsentRequest) =>
      apiFetch<ConsentStatus>('/consents', { method: 'POST', json: request }),
  });
}

/**
 * Publica una versión nueva de la política del colegio (`PUT /consents/policy`,
 * solo admin). Desde ese momento todos sus estudiantes tienen que aceptarla otra vez.
 *
 * @returns La mutación; al terminar deja la versión nueva en la caché.
 * @throws {ApiError} 400 si el texto está vacío o pasa del máximo.
 */
export function usePublishPolicy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: UpdateConsentPolicyRequest) =>
      apiFetch<CurrentConsentPolicy>('/consents/policy', { method: 'PUT', json: request }),
    onSuccess: (policy) => queryClient.setQueryData(POLICY_KEY, policy),
  });
}
