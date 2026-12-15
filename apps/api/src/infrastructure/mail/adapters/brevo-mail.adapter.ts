import type { MailAdapter, MailDelivery } from '../mail.types';
import type { MailSender } from '../mail.rules';

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const TIMEOUT_MS = 10_000;

/**
 * Adaptador `brevo`: envía por la API HTTP de Brevo con `fetch` (sin SDK).
 * Se usa HTTP y no SMTP porque Render Free bloquea los puertos SMTP.
 *
 * Ojo: si falla, el error lleva solo el código HTTP. La respuesta de Brevo
 * puede repetir el destinatario y la API key nunca debe salir en un log.
 */
export class BrevoMailAdapter implements MailAdapter {
  /**
   * @param apiKey clave de la API de Brevo (secreto).
   * @param sender remitente ya verificado en Brevo.
   */
  constructor(
    private readonly apiKey: string,
    private readonly sender: MailSender,
  ) {}

  /**
   * Envía el correo a Brevo.
   * @throws Error si Brevo responde con error, si no responde en 10 s o si falla la red.
   */
  async deliver({ message, rendered }: MailDelivery): Promise<void> {
    const response = await fetch(BREVO_URL, {
      method: 'POST',
      headers: {
        'api-key': this.apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: this.sender,
        to: [{ email: message.to }],
        subject: rendered.subject,
        htmlContent: rendered.html,
        textContent: rendered.text,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Brevo respondió con estado ${response.status}`);
    }
  }
}
