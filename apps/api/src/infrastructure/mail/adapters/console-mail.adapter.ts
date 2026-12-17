import { Logger } from '@nestjs/common';
import { maskEmail } from '../mail.rules';
import type { MailAdapter, MailDelivery } from '../mail.types';

/**
 * Adaptador `console`: en vez de enviar el correo, lo escribe en el log de la
 * API. Sirve en local y en pruebas mientras no hay proveedor real (S2, HU-49).
 *
 * En producción el destinatario sale enmascarado (Ley 1581: el log no es lugar
 * para datos personales). Los datos de la plantilla sí salen completos, porque
 * sin el enlace nadie podría activar su cuenta mientras no haya correo real.
 * El restablecimiento de contraseña solo registra que la solicitud se procesó.
 */
export class ConsoleMailAdapter implements MailAdapter {
  private readonly logger = new Logger('Mail');

  /** @param maskRecipient si es true, oculta el correo del destinatario. */
  constructor(private readonly maskRecipient: boolean) {}

  /** Escribe el correo en el log. Nunca falla. */
  deliver({ message }: MailDelivery): Promise<void> {
    if (message.template === 'PASSWORD_RESET') {
      this.logger.log('[PASSWORD_RESET] Solicitud procesada por el adaptador de consola.');
      return Promise.resolve();
    }
    const to = this.maskRecipient ? maskEmail(message.to) : message.to;
    this.logger.log(`[${message.template}] para ${to}: ${JSON.stringify(message.data)}`);
    return Promise.resolve();
  }
}
