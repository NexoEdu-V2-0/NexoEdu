import type {
  ActivateAccountRequest,
  ActivationInfoResponse,
  LoginResponse,
} from '@nexoedu/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';

/**
 * Consulta el enlace de activación (`GET /auth/activation/:token`) sin
 * gastarlo, para mostrar el correo antes de pedir la contraseña.
 *
 * No se reintenta ni se vuelve a pedir al enfocar la ventana: un 410 no cambia
 * repitiendo, y cada consulta cuenta para el límite de intentos de la API.
 *
 * @param token Token del enlace, tal como llega en la URL.
 * @returns La consulta; `error` es un `ApiError` 410 si el enlace venció o ya se usó.
 */
export function useActivationInfo(token: string) {
  return useQuery({
    queryKey: ['activation', token],
    queryFn: () =>
      apiFetch<ActivationInfoResponse>(`/auth/activation/${encodeURIComponent(token)}`),
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  });
}

/**
 * Activa la cuenta con la contraseña nueva (`POST /auth/activate`). La API
 * responde igual que un login: access token y cookie de renovación.
 *
 * @returns La mutación; `mutateAsync` devuelve el `LoginResponse`.
 * @throws {ApiError} 410 si el enlace venció mientras escribía, 400 si la contraseña no sirve.
 */
export function useActivateAccount() {
  return useMutation({
    mutationFn: (request: ActivateAccountRequest) =>
      apiFetch<LoginResponse>('/auth/activate', { method: 'POST', json: request }),
  });
}
