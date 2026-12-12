import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AuthGuardsModule } from './common/guards/auth-guards.module';
import { HealthController } from './health/health.controller';
import { CatalogsModule } from './core/catalogs/catalogs.module';
import { AuditModule } from './core/audit/audit.module';
import { AppThrottleModule } from './common/throttle/throttle.module';
import { AuthModule } from './core/auth/auth.module';
import { CorePrismaModule } from './core/prisma/core-prisma.module';
import { TenantPrismaModule } from './tenant-platform/tenant-prisma.module';
import { RequestContextMiddleware } from './common/context/request-context.middleware';

/** Módulo raíz: aquí se registran los módulos de la API. */
@Module({
  imports: [
    CorePrismaModule,
    TenantPrismaModule,
    AppThrottleModule,
    AuditModule,
    CatalogsModule,
    AuthModule,
    AuthGuardsModule,
  ],
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  /** Registra el contexto antes de que cualquier ruta procese la petición. */
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
