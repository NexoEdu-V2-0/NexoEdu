import type { Role } from './roles';

/** Credenciales que recibe el inicio de sesión. */
export interface LoginRequest {
  email: string;
  password: string;
}

/** Identidad y colegio que la API presenta para la sesión actual. */
export interface SessionUser {
  id: string;
  email: string;
  role: Role;
  tenantId: string | null;
  tenantName: string | null;
  mustConsent: boolean;
}

/** Respuesta de inicio y renovación de sesión. `expiresIn` se expresa en segundos. */
export interface LoginResponse {
  accessToken: string;
  expiresIn: number;
  user: SessionUser;
}
