import { Global, Module } from '@nestjs/common';
import { loadMailConfig } from '../../config/env';
import { ConsoleMailAdapter } from './console-mail.adapter';
import { MailService } from './mail.service';

/**
 * Módulo global de correo: cualquier servicio inyecta `MailService` y aquí se
 * decide el adaptador con `MAIL_PROVIDER`. En S2 (HU-49) se agregan smtp y brevo.
 */
@Global()
@Module({
  providers: [
    {
      provide: MailService,
      useFactory: (): MailService => {
        const config = loadMailConfig();
        return new ConsoleMailAdapter(config.maskRecipients);
      },
    },
  ],
  exports: [MailService],
})
export class MailModule {}
