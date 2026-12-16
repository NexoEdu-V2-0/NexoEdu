import { Global, Module } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { loadAlertsConfig } from '../../config/env';
import { MailService } from '../mail/mail.service';
import { QueueModule } from '../queue/queue.module';
import { QueueService } from '../queue/queue.service';
import { AlertService } from './alert.service';

/**
 * Módulo global de alertas: auth, el guard de colegio, el filtro de errores y
 * el worker de correo inyectan `AlertService`.
 *
 * `MailService` también necesita a `AlertService`, así que este módulo no lo
 * importa: lo busca con `ModuleRef` recién cuando va a enviar una alerta, y
 * así no hay dependencia circular entre módulos.
 */
@Global()
@Module({
  imports: [QueueModule],
  providers: [
    {
      provide: AlertService,
      useFactory: (queues: QueueService, moduleRef: ModuleRef): AlertService =>
        new AlertService(
          queues,
          () => moduleRef.get(MailService, { strict: false }),
          loadAlertsConfig(),
        ),
      inject: [QueueService, ModuleRef],
    },
  ],
  exports: [AlertService],
})
export class AlertsModule {}
