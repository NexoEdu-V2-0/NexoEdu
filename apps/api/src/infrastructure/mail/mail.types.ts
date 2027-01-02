/**
 * Plantillas de correo que conoce la API (contratos.md §7). Cada PR que
 * necesite una nueva la agrega aquí; los datos de cada una están en `templates/`.
 */
export type MailTemplate =
  | 'ADMIN_INVITATION'
  | 'STUDENT_INVITATION'
  | 'PASSWORD_RESET'
  | 'CAMPAIGN_CONFIRMATION'
  | 'CAMPAIGN_REMINDER'
  | 'CAMPAIGN_STAGE'
  | 'EXIT_REQUEST_REJECTED'
  | 'STUDENT_WITHDRAWN'
  | 'STUDENT_REENROLLED'
  | 'SECURITY_ALERT';

/** Un correo listo para enviar: a quién, con qué plantilla y qué datos rellena. */
export interface MailMessage {
  to: string;
  template: MailTemplate;
  /** Valores que la plantilla pinta (nombre del colegio, enlace…). */
  data: Record<string, string>;
}

/** Proveedores de correo (`MAIL_PROVIDER`). */
export type MailProvider = 'console' | 'smtp' | 'brevo';

/** Correo ya armado por una plantilla: lo que de verdad ve quien lo recibe. */
export interface RenderedMail {
  subject: string;
  html: string;
  text: string;
}

/** Lo que recibe un adaptador: el mensaje original y su contenido ya renderizado. */
export interface MailDelivery {
  message: MailMessage;
  rendered: RenderedMail;
}

/**
 * Contrato de cada proveedor de correo. Solo sabe entregar un correo ya
 * armado; las plantillas, la cola y el límite diario viven en `MailService`.
 */
export interface MailAdapter {
  /**
   * Entrega un correo al proveedor.
   * @param delivery mensaje original y contenido renderizado.
   * @throws Error si el proveedor no pudo recibirlo.
   */
  deliver(delivery: MailDelivery): Promise<void>;
}
