import type { Role } from './roles';

/**
 * Estados de una cuenta. Espeja el enum `UserStatus` de Prisma (contratos §3.1).
 *
 * - `PENDING_ACTIVATION`: se creó por invitación y aún no tiene contraseña.
 * - `ACTIVE`: puede iniciar sesión.
 * - `DISABLED`: desactivada; no puede iniciar sesión.
 */
export const UserStatus = {
  PENDING_ACTIVATION: 'PENDING_ACTIVATION',
  ACTIVE: 'ACTIVE',
  DISABLED: 'DISABLED',
} as const;

/** Tipo de los valores posibles de {@link UserStatus}. */
export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus];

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
  /**
   * Nombre para mostrar en la tarjeta de la cuenta (por ejemplo, "Valentina Rojas").
   * Pendiente back (HU-30F): mientras no llegue, la web muestra el correo.
   * `null` cuando la persona no tiene nombre guardado.
   */
  displayName?: string | null;
}

/** Respuesta de inicio y renovación de sesión. `expiresIn` se expresa en segundos. */
export interface LoginResponse {
  accessToken: string;
  expiresIn: number;
  user: SessionUser;
}

/** Datos que muestra la pantalla después de validar el enlace de activación. */
export interface ActivationInfoResponse {
  email: string;
  requiresGuardianConsent: boolean;
}

/** Credenciales enviadas para activar la cuenta y abrir una sesión. */
export interface ActivateAccountRequest {
  token: string;
  password: string;
}
