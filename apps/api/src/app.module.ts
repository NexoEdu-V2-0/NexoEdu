import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { CorePrismaModule } from './core/prisma/core-prisma.module';

/** Módulo raíz: aquí se registran los módulos de la API. */
@Module({
  imports: [CorePrismaModule],
  controllers: [HealthController],
})
export class AppModule {}
