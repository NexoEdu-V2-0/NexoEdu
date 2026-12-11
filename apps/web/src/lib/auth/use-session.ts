import type { LoginRequest, SessionUser } from '@nexoedu/shared';
import { createContext, useContext } from 'react';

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

/** Contexto de la sesión. Lo llena `SessionProvider` (session.tsx). */
export const SessionContext = createContext<SessionValue | null>(null);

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
