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
  /**
   * Solo llega para el `SUPER_ADMIN`: dice si tiene el MFA activo, para que la web
   * sepa si debe ofrecerle la pantalla de configuración. Los demás roles no lo traen.
   */
  mfaEnabled?: boolean;
}

/** Respuesta de inicio y renovación de sesión. `expiresIn` se expresa en segundos. */
export interface LoginResponse {
  accessToken: string;
  expiresIn: number;
  user: SessionUser;
}

/**
 * Lo que responde `POST /auth/login` en vez de una sesión cuando el superadmin tiene
 * el MFA activo. No pone cookie: todavía falta el código del celular.
 */
export interface MfaChallengeResponse {
  mfaRequired: true;
  /**
   * JWT de 5 minutos con su propia audiencia, así no sirve como access token.
   * Solo vale para terminar el login en `POST /auth/login/mfa`.
   */
  mfaToken: string;
  /** Segundos de vida de `mfaToken` (300). */
  expiresIn: number;
}

/**
 * Respuesta de `POST /auth/login`: la sesión o el reto de MFA. La web los distingue
 * con `'mfaRequired' in result`.
 */
export type LoginResult = LoginResponse | MfaChallengeResponse;

/** Primer paso para configurar el MFA desde una sesión activa. */
export interface MfaSetupRequest {
  /**
   * Se vuelve a pedir la contraseña para que alguien con una sesión robada no pueda
   * enrolar su propio celular.
   */
  currentPassword: string;
}

/** Datos para registrar la cuenta en la app de autenticación. */
export interface MfaSetupResponse {
  /**
   * URI `otpauth://` que la web dibuja como QR. Lleva el secreto adentro, así que
   * la web no la guarda ni la escribe en logs.
   */
  otpauthUrl: string;
}

/** Confirma la configuración y deja el MFA activo. */
export interface MfaVerifyRequest {
  /** Los 6 dígitos que muestra la app de autenticación. */
  code: string;
}

/** Segundo paso del login cuando hay MFA. */
export interface LoginMfaRequest {
  /** El que entregó `POST /auth/login` en {@link MfaChallengeResponse}. */
  mfaToken: string;
  /** Los 6 dígitos que muestra la app de autenticación. */
  code: string;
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
