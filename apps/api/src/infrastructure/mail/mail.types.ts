/**
 * Plantillas de correo que conoce la API (contratos.md §7). Cada PR que
 * necesite una nueva la agrega aquí; por ahora solo se usa ADMIN_INVITATION.
 */
export type MailTemplate =
  | 'ADMIN_INVITATION'
  | 'STUDENT_INVITATION'
  | 'PASSWORD_RESET'
  | 'CAMPAIGN_CONFIRMATION'
  | 'CAMPAIGN_REMINDER'
  | 'SECURITY_ALERT';

/** Un correo listo para enviar: a quién, con qué plantilla y qué datos rellena. */
export interface MailMessage {
  to: string;
  template: MailTemplate;
  /** Valores que la plantilla pinta (nombre del colegio, enlace…). */
  data: Record<string, string>;
}

/** Proveedores de correo. En S1 solo existe `console`; smtp y brevo llegan en S2 (HU-49). */
export type MailProvider = 'console';
