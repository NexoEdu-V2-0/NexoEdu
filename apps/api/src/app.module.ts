import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';

/** Módulo raíz: aquí se registran los módulos de la API. */
@Module({
  imports: [PrismaModule],
  controllers: [HealthController],
})
export class AppModule {}
