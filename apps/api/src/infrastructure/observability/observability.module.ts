import { Global, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import type { DestinationStream } from 'pino';
import { RequestContextMiddleware } from '../../common/context/request-context.middleware';
import { loadLogConfig } from '../../config/env';
import { buildLoggerParams } from './logger.config';

/**
 * Solo para pruebas: permite leer el log desde logs.e2e-spec.ts. La API nunca lo
 * asigna, así que escribe en la salida estándar.
 */
export const logOutput: { destination?: DestinationStream } = {};

/**
 * Módulo de observabilidad (HU-67): contexto de la petición y logger.
 *
 * El middleware del contexto se registra aquí y no en AppModule por el orden: el
 * de pino-http viene de un módulo global, y Nest corre primero los middleware de
 * los módulos globales. Como este también es global y se carga antes que el
 * LoggerModule que importa, el correlationId ya existe cuando pino-http lo pide.
 */
@Global()
@Module({
  imports: [
    LoggerModule.forRootAsync({
      useFactory: () => buildLoggerParams(loadLogConfig(), logOutput.destination),
    }),
  ],
})
export class ObservabilityModule implements NestModule {
  /** Registra el contexto antes de que cualquier ruta procese la petición. */
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
