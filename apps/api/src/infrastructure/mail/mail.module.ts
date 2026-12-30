import { Global, Module } from '@nestjs/common';
import { loadMailConfig } from '../../config/env';
import { AuditService } from '../../core/audit/audit.service';
import { AlertService } from '../alerts/alert.service';
import { QueueModule } from '../queue/queue.module';
import { QueueService } from '../queue/queue.service';
import { BrevoMailAdapter } from './adapters/brevo-mail.adapter';
import { ConsoleMailAdapter } from './adapters/console-mail.adapter';
import { SmtpMailAdapter } from './adapters/smtp-mail.adapter';
import { parseMailFrom } from './mail.rules';
import { MailService } from './mail.service';
import type { MailAdapter } from './mail.types';

/**
 * Elige el adaptador según `MAIL_PROVIDER`.
 * @throws Error si falta la configuración del proveedor elegido.
 */
function createAdapter(config = loadMailConfig()): MailAdapter {
  switch (config.provider) {
    case 'smtp':
      return new SmtpMailAdapter(config.smtp.host, config.smtp.port, config.from);
    case 'brevo':
      // loadMailConfig ya garantiza que la clave existe cuando el proveedor es brevo.
      return new BrevoMailAdapter(config.brevoApiKey ?? '', parseMailFrom(config.from));
    default:
      return new ConsoleMailAdapter(config.hideConsoleContent);
  }
}

/**
 * Módulo global de correo: cualquier servicio inyecta `MailService`. Importa
 * QueueModule para saber si hay Redis (cola) o no (envío directo).
 */
@Global()
@Module({
  imports: [QueueModule],
  providers: [
    {
      provide: MailService,
      useFactory: (
        queues: QueueService,
        audit: AuditService,
        alerts: AlertService,
      ): MailService => {
        const config = loadMailConfig();
        return new MailService(queues, createAdapter(config), audit, config.dailyLimit, alerts);
      },
      inject: [QueueService, AuditService, AlertService],
    },
  ],
  exports: [MailService],
})
export class MailModule {}
