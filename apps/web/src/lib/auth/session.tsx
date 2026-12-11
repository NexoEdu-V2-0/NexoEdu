import type { LoginRequest, LoginResponse, SessionUser } from '@nexoedu/shared';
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
import { apiFetch, renewSession } from '@/lib/api/client';
import { clear, setAccessToken } from '@/lib/api/token-store';

/** En qué punto está la sesión: cargando el refresh inicial, con sesión o sin ella. */
export type SessionStatus = 'loading' | 'authenticated' | 'anonymous';

/** Lo que expone {@link useSession} a las pantallas (contratos §8). */
export interface SessionValue {
  /** Usuario de la sesión, o `null` si no hay sesión. */
  user: SessionUser | null;
  status: SessionStatus;
  /**
   * Inicia sesión con correo y contraseña.
   * @throws {ApiError} Si la API rechaza las credenciales.
   */
  login: (request: LoginRequest) => Promise<SessionUser>;
  /** Cierra la sesión en la API y limpia todo lo que hay en memoria. */
  logout: () => Promise<void>;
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
      const response = await apiFetch<LoginResponse>('/auth/login', {
        method: 'POST',
        json: request,
      });
      startSession(response);
      return response.user;
    },
    [startSession],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch<void>('/auth/logout', { method: 'POST' });
    } finally {
      // Aunque la API falle, en este navegador la sesión se cierra igual.
      endSession();
    }
  }, [endSession]);

  const user = current?.user ?? null;
  const value = useMemo<SessionValue>(
    () => ({ user, status, login, logout }),
    [user, status, login, logout],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
