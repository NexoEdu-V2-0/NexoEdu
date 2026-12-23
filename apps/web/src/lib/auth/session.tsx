import type {
  LoginRequest,
  LoginResponse,
  LoginResult,
  MfaChallengeResponse,
  SessionUser,
} from '@nexoedu/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, apiFetch, renewSession, setSessionRenewedListener } from '@/lib/api/client';
import { clear, setAccessToken } from '@/lib/api/token-store';
import { setSupportAccess } from '@/lib/support/support-store';

/** En qué punto está la sesión: cargando el refresh inicial, con sesión o sin ella. */
export type SessionStatus = 'loading' | 'authenticated' | 'anonymous';

/** Lo que expone {@link useSession} a las pantallas (contratos §8). */
export interface SessionValue {
  /** Usuario de la sesión, o `null` si no hay sesión. */
  user: SessionUser | null;
  status: SessionStatus;
  /**
   * Inicia sesión con correo y contraseña. Si es un superadmin con verificación en
   * dos pasos no abre la sesión: devuelve el reto para pedirle el código.
   * @throws {ApiError} Si la API rechaza las credenciales.
   */
  login: (request: LoginRequest) => Promise<SessionUser | MfaChallengeResponse>;
  /** Cierra la sesión en la API y limpia todo lo que hay en memoria. */
  logout: () => Promise<void>;
  /**
   * Abre la sesión con una respuesta que llegó sin pasar por `login`: la de
   * `POST /auth/activate`, la de `POST /auth/login/mfa` o la de `renewSession()` después de aceptar el
   * consentimiento (contratos §8).
   */
  startSession: (response: LoginResponse) => void;
}

/** Contexto de la sesión. Lo llena {@link SessionProvider}. */
const SessionContext = createContext<SessionValue | null>(null);

/**
 * Devuelve la sesión actual.
 *
 * @throws {Error} Si se usa fuera de `SessionProvider` (es un error de programación).
 */
export function useSession(): SessionValue {
  const session = useContext(SessionContext);
  if (!session) {
    throw new Error('useSession debe usarse dentro de SessionProvider.');
  }
  return session;
}

// Renovamos un minuto antes de que venza el access token, así ninguna
// petición sale con un token recién expirado.
const RENEW_BEFORE_SECONDS = 60;

/**
 * Revoca la sesión en la API (`POST /auth/logout`).
 *
 * `apiFetch` no renueva el token en las rutas `/auth/*`, así que si el access
 * token ya venció el logout recibe 401 y la API no borra la cookie de refresh:
 * al recargar, la persona volvería a entrar sola. Por eso, ante un 401,
 * renovamos y repetimos el logout una sola vez.
 *
 * @throws {ApiError} Si la API responde con otro error.
 */
async function revokeSession(): Promise<void> {
  try {
    await apiFetch<void>('/auth/logout', { method: 'POST' });
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    // Si tampoco se puede renovar, la cookie ya no sirve y no queda nada que revocar.
    const renewed = await renewSession();
    if (!renewed) return;
    await apiFetch<void>('/auth/logout', { method: 'POST' });
  }
}

/**
 * Guarda la sesión de la app: el usuario en estado de React y el access token
 * en el token-store (solo memoria). Al montar intenta recuperar la sesión con
 * la cookie de refresh, que es HttpOnly y el front nunca lee.
 *
 * @param props.children La app.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SessionStatus>('loading');
  // La última respuesta de login o refresh: trae el usuario y cuándo vence el token.
  const [current, setCurrent] = useState<LoginResponse | null>(null);

  const startSession = useCallback((response: LoginResponse) => {
    setAccessToken(response.accessToken);
    setCurrent(response);
    setStatus('authenticated');
  }, []);

  const endSession = useCallback(() => {
    clear();
    setSupportAccess(null);
    // Borramos la caché para que la siguiente persona en este navegador no
    // vea datos de la anterior.
    queryClient.clear();
    setCurrent(null);
    setStatus('anonymous');
  }, [queryClient]);

  // Al abrir la app intentamos recuperar la sesión con la cookie de refresh.
  useEffect(() => {
    let cancelled = false;
    // renewSession comparte la petición en curso: si React monta dos veces
    // (StrictMode en desarrollo) sale un solo refresh y la cookie no se quema.
    renewSession().then((response) => {
      if (cancelled) return;
      if (response) startSession(response);
      else setStatus('anonymous');
    });
    return () => {
      cancelled = true;
    };
  }, [startSession]);

  // Si apiFetch renueva por un 401, nos avisa para reprogramar el temporizador
  // con el nuevo expiresIn y no renovar con el horario del token anterior.
  useEffect(() => {
    setSessionRenewedListener(startSession);
    return () => setSessionRenewedListener(null);
  }, [startSession]);

  // Cada vez que llega un token nuevo programamos su renovación.
  useEffect(() => {
    if (!current) return;
    const delayMs = Math.max(current.expiresIn - RENEW_BEFORE_SECONDS, 0) * 1000;
    const timer = setTimeout(async () => {
      const renewed = await renewSession();
      if (renewed) startSession(renewed);
      else endSession();
    }, delayMs);
    return () => clearTimeout(timer);
  }, [current, startSession, endSession]);

  const login = useCallback(
    async (request: LoginRequest) => {
      const response = await apiFetch<LoginResult>('/auth/login', {
        method: 'POST',
        json: request,
      });
      if ('mfaRequired' in response) return response;
      startSession(response);
      return response.user;
    },
    [startSession],
  );

  const logout = useCallback(async () => {
    try {
      await revokeSession();
    } finally {
      // Aunque la API falle, en este navegador la sesión se cierra igual.
      endSession();
    }
  }, [endSession]);

  const user = current?.user ?? null;
  const value = useMemo<SessionValue>(
    () => ({ user, status, login, logout, startSession }),
    [user, status, login, logout, startSession],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
