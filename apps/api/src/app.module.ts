import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { CatalogsModule } from './core/catalogs/catalogs.module';
import { CorePrismaModule } from './core/prisma/core-prisma.module';

/** Módulo raíz: aquí se registran los módulos de la API. */
@Module({
  imports: [CorePrismaModule, CatalogsModule],
  controllers: [HealthController],
})
export class AppModule {}
