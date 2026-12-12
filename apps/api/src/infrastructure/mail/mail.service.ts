import type { MailMessage } from './mail.types';

/**
 * Envío de correos (contratos.md §7). Es una clase abstracta y no una
 * interfaz para poder usarla como token de inyección en Nest: los servicios
 * piden `MailService` y MailModule decide qué adaptador les toca según
 * `MAIL_PROVIDER`. Así cambiar a Brevo o al SMTP de la Alcaldía no toca a
 * quien envía.
 */
export abstract class MailService {
  /**
   * Envía (o en S2, encola) un correo.
   * @param message destinatario, plantilla y datos.
   * @throws Error si el proveedor no pudo recibir el correo.
   */
  abstract send(message: MailMessage): Promise<void>;
}
