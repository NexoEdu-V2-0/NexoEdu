import { Logger } from '@nestjs/common';
import { MailService } from './mail.service';
import { maskEmail } from './mail.rules';
import type { MailMessage } from './mail.types';

/**
 * Adaptador `console`: en vez de enviar el correo, lo escribe en el log de la
 * API. Sirve en local y en pruebas mientras no hay proveedor real (S2, HU-49).
 *
 * En producción el destinatario sale enmascarado (Ley 1581: el log no es lugar
 * para datos personales). Los datos de la plantilla sí salen completos, porque
 * sin el enlace nadie podría activar su cuenta mientras no haya correo real.
 */
export class ConsoleMailAdapter extends MailService {
  private readonly logger = new Logger('Mail');

  /** @param maskRecipient si es true, oculta el correo del destinatario. */
  constructor(private readonly maskRecipient: boolean) {
    super();
  }

  /** Escribe el correo en el log. Nunca falla. */
  send(message: MailMessage): Promise<void> {
    const to = this.maskRecipient ? maskEmail(message.to) : message.to;
    this.logger.log(`[${message.template}] para ${to}: ${JSON.stringify(message.data)}`);
    return Promise.resolve();
  }
}
