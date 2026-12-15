import { createTransport, type Transporter } from 'nodemailer';
import type { MailAdapter, MailDelivery } from '../mail.types';

/**
 * Adaptador `smtp`: entrega por SMTP con `nodemailer`. Hoy se usa con Mailpit
 * en local (sin usuario ni TLS) para ver los correos en http://localhost:8025.
 * No escribe en el log ni el contenido ni los enlaces del correo.
 */
export class SmtpMailAdapter implements MailAdapter {
  private readonly transporter: Transporter;

  /**
   * @param host servidor SMTP.
   * @param port puerto SMTP.
   * @param from remitente tal como viene en MAIL_FROM.
   */
  constructor(
    host: string,
    port: number,
    private readonly from: string,
  ) {
    // Sin autenticación ni TLS a propósito: solo apunta a Mailpit en desarrollo.
    // Para un SMTP real habría que agregar credenciales (decisión futura).
    this.transporter = createTransport({ host, port, secure: false });
  }

  /**
   * Envía el correo por SMTP.
   * @throws Error si el servidor SMTP no lo acepta.
   */
  async deliver({ message, rendered }: MailDelivery): Promise<void> {
    await this.transporter.sendMail({
      from: this.from,
      to: message.to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
  }
}
