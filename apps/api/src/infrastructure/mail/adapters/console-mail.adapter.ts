import { Logger } from '@nestjs/common';
import type { MailAdapter, MailDelivery } from '../mail.types';

/**
 * Adaptador `console`: en vez de enviar el correo, lo escribe en el log de la
 * API. Sirve para probar en local sin proveedor de correo (HU-49).
 *
 * En producción solo escribe el nombre de la plantilla. Los datos traen nombres
 * (muchos de menores) y enlaces con token: quien lea el log podría activar una
 * cuenta ajena. Para que el correo llegue de verdad hay que usar `brevo` o `smtp`.
 * El restablecimiento de contraseña nunca registra su enlace.
 */
export class ConsoleMailAdapter implements MailAdapter {
  private readonly logger = new Logger('Mail');

  /** @param hideContent si es true, no escribe destinatario ni datos. */
  constructor(private readonly hideContent: boolean) {}

  /** Escribe el correo en el log. Nunca falla. */
  deliver({ message }: MailDelivery): Promise<void> {
    if (this.hideContent) {
      this.logger.log(`[${message.template}] Procesado por el adaptador de consola.`);
      return Promise.resolve();
    }
    if (message.template === 'PASSWORD_RESET') {
      this.logger.log('[PASSWORD_RESET] Solicitud procesada por el adaptador de consola.');
      return Promise.resolve();
    }
    this.logger.log(`[${message.template}] para ${message.to}: ${JSON.stringify(message.data)}`);
    return Promise.resolve();
  }
}
