import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { loadRedisUrl } from '../../config/env';
import { QueueService } from './queue.service';

@Module({
  providers: [{ provide: QueueService, useFactory: () => QueueService.connect(loadRedisUrl()) }],
  exports: [QueueService],
})
class QueueConnectionModule {}

/** Configura BullMQ y comparte el estado de Redis con los módulos que usan colas. */
@Module({
  imports: [
    QueueConnectionModule,
    BullModule.forRootAsync({
      imports: [QueueConnectionModule],
      inject: [QueueService],
      // Los módulos de dominio activan sus colas solo si Redis quedó disponible.
      useFactory: (queues: QueueService) => ({
        connection: queues.connection ?? {
          lazyConnect: true,
          enableOfflineQueue: false,
          retryStrategy: () => null,
        },
      }),
    }),
  ],
  exports: [QueueConnectionModule],
})
export class QueueModule {}
