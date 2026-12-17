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
   * Para el estudiante: primer nombre y primer apellido. `null` para el admin y el
   * superadmin, que no tienen nombre guardado: ahí la web muestra el correo.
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

/** Solicitud pública de un enlace de restablecimiento. */
export interface ForgotPasswordRequest {
  email: string;
}

/** Respuesta 202 con el mismo mensaje para cualquier correo válido. */
export interface ForgotPasswordResponse {
  message: string;
}

/** Credenciales para restablecer la contraseña desde un enlace de un solo uso. */
export interface ResetPasswordRequest {
  token: string;
  /** Mínimo 10 caracteres y fuera de la lista de contraseñas comunes. */
  newPassword: string;
}

/** Credenciales para cambiar la contraseña desde una sesión activa. */
export interface ChangePasswordRequest {
  currentPassword: string;
  /** Mínimo 10 caracteres y fuera de la lista de contraseñas comunes. */
  newPassword: string;
}
