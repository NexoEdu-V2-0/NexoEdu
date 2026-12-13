/** Pasos del provisioning, en el orden en que corren (contratos.md §7). */
export type ProvisioningStep =
  | 'CREATE_SCHEMA'
  | 'MIGRATE'
  | 'GRANT_RUNTIME_ACCESS'
  | 'GRADUATES_CAMPAIGN'
  | 'INVITE_ADMIN'
  | 'MARK_ACTIVE';

/**
 * Lo que se guarda en `tenants.provisioning_error` cuando falla un paso.
 *
 * Son textos fijos a propósito: el error real puede traer SQL, nombres de
 * tablas o la URL de la base, y este campo lo ve el superadmin en pantalla
 * (HU-23). El detalle completo queda solo en el log de la API.
 */
export const PROVISIONING_ERROR_MESSAGES: Record<ProvisioningStep, string> = {
  CREATE_SCHEMA: 'No se pudo crear el espacio de datos del colegio.',
  MIGRATE: 'No se pudieron crear las tablas del colegio.',
  GRANT_RUNTIME_ACCESS: 'No se pudieron dar los permisos de acceso al colegio.',
  GRADUATES_CAMPAIGN: 'No se pudo crear la campaña de graduados.',
  INVITE_ADMIN: 'No se pudo enviar la invitación al administrador.',
  MARK_ACTIVE: 'No se pudo activar el colegio.',
};

/** Error de un paso concreto; guarda el paso para elegir el mensaje. */
export class ProvisioningStepError extends Error {
  /**
   * @param step paso que falló.
   * @param cause error original (solo para el log).
   */
  constructor(
    readonly step: ProvisioningStep,
    readonly cause: unknown,
  ) {
    super(`Falló el paso ${step} del provisioning`);
  }
}

/**
 * Arma el enlace de activación que va en el correo.
 * @param webBaseUrl URL del front sin `/` final (WEB_BASE_URL).
 * @param token token en claro (base64url, no necesita escaparse).
 */
export function activationUrl(webBaseUrl: string, token: string): string {
  return `${webBaseUrl}/activate/${token}`;
}
