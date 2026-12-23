import type {
  ActivateAccountRequest,
  ActivationInfoResponse,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  ForgotPasswordResponse,
  LoginMfaRequest,
  LoginResponse,
  MfaSetupRequest,
  MfaSetupResponse,
  MfaVerifyRequest,
  ResetPasswordRequest,
} from '@nexoedu/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError, apiFetch, renewSession } from '@/lib/api/client';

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

/**
 * Pide el enlace para restablecer la contraseña (`POST /auth/forgot-password`).
 * La API responde lo mismo exista o no el correo, para no revelar quién tiene cuenta.
 *
 * @returns La mutación; `mutateAsync` devuelve el mensaje que hay que mostrar.
 * @throws {ApiError} 429 si se pidieron demasiados enlaces.
 */
export function useForgotPassword() {
  return useMutation({
    mutationFn: (request: ForgotPasswordRequest) =>
      apiFetch<ForgotPasswordResponse>('/auth/forgot-password', { method: 'POST', json: request }),
  });
}

/**
 * Guarda la contraseña nueva con el enlace del correo (`POST /auth/reset-password`).
 * La API cierra todas las sesiones de la cuenta.
 *
 * @throws {ApiError} 410 si el enlace ya no sirve, 400 si la contraseña no cumple.
 */
export function useResetPassword() {
  return useMutation({
    mutationFn: (request: ResetPasswordRequest) =>
      apiFetch<void>('/auth/reset-password', { method: 'POST', json: request }),
  });
}

/**
 * Cambia la contraseña con la sesión abierta (`POST /auth/change-password`). La
 * API conserva esta sesión y cierra las demás.
 *
 * @throws {ApiError} 400 con el campo si la actual está mal o la nueva no cumple.
 */
export function useChangePassword() {
  return useMutation({
    mutationFn: (request: ChangePasswordRequest) =>
      postWithSession<void>('/auth/change-password', request),
  });
}

/**
 * Termina el login de una cuenta con verificación en dos pasos (`POST /auth/login/mfa`).
 *
 * @returns La mutación; `mutateAsync` devuelve el `LoginResponse` para abrir la sesión.
 * @throws {ApiError} 401 `MFA_CODE_INVALID` si el código no sirve, 401 `UNAUTHORIZED` si
 * pasaron los 5 minutos del reto y 429 si hubo demasiados intentos.
 */
export function useLoginMfa() {
  return useMutation({
    mutationFn: (request: LoginMfaRequest) =>
      apiFetch<LoginResponse>('/auth/login/mfa', { method: 'POST', json: request }),
    gcTime: 0,
  });
}

/**
 * Empieza a configurar la verificación en dos pasos (`POST /auth/mfa/setup`).
 *
 * @returns La mutación; `mutateAsync` devuelve la dirección `otpauth://` del QR.
 * @throws {ApiError} 400 en `currentPassword` si está mal, 409 si ya estaba activa.
 */
export function useSetupMfa() {
  return useMutation({
    mutationFn: (request: MfaSetupRequest) =>
      postWithSession<MfaSetupResponse>('/auth/mfa/setup', request),
    // La respuesta trae el secreto: que no quede en la caché al salir de la pantalla.
    gcTime: 0,
  });
}

/**
 * Activa la verificación en dos pasos con el primer código (`POST /auth/mfa/verify`).
 *
 * @throws {ApiError} 400 en `code` si no coincide, 409 si falta configurarla o ya estaba activa.
 */
export function useVerifyMfa() {
  return useMutation({
    mutationFn: (request: MfaVerifyRequest) => postWithSession<void>('/auth/mfa/verify', request),
  });
}

/**
 * Envía una petición de `/auth/*` que necesita la sesión abierta. `apiFetch` no
 * renueva en esas rutas, y aquí un 401 no es un dato malo (eso es un 400): es que el
 * access token venció, así que renovamos y repetimos una vez.
 */
async function postWithSession<T>(path: string, json: unknown): Promise<T> {
  const send = () => apiFetch<T>(path, { method: 'POST', json });
  try {
    return await send();
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    if (!(await renewSession())) throw error;
    return send();
  }
}
