import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { AuthGuardsModule } from './common/guards/auth-guards.module';
import { HealthController } from './health/health.controller';
import { HealthRepository } from './health/health.repository';
import { HealthService } from './health/health.service';
import { CatalogsModule } from './core/catalogs/catalogs.module';
import { AuditModule } from './core/audit/audit.module';
import { AppThrottleModule } from './common/throttle/throttle.module';
import { AuthModule } from './core/auth/auth.module';
import { CorePrismaModule } from './core/prisma/core-prisma.module';
import { TenantPrismaModule } from './tenant-platform/tenant-prisma.module';
import { TenantContextModule } from './tenant-platform/tenant-context.module';
import { AlertsModule } from './infrastructure/alerts/alerts.module';
import { MailModule } from './infrastructure/mail/mail.module';
import { QueueModule } from './infrastructure/queue/queue.module';
import { StorageModule } from './infrastructure/storage/storage.module';
import { TenantsModule } from './core/tenants/tenants.module';
import { ContextualAccessModule } from './core/contextual-access/contextual-access.module';
import { StudentsModule } from './modules/students/students.module';
import { ConsentsModule } from './modules/consents/consents.module';
import { ImportsModule } from './modules/imports/imports.module';
import { CampaignsModule } from './modules/campaigns/campaigns.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { IndicatorsModule } from './modules/indicators/indicators.module';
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
    // Va después de AuthGuardsModule: los APP_GUARD corren en el orden en que se registran
    // sus módulos, y TenantGuard necesita el usuario que deja JwtAuthGuard.
    TenantContextModule,
    QueueModule,
    AlertsModule,
    MailModule,
    StorageModule,
    TenantsModule,
    ContextualAccessModule,
    StudentsModule,
    ConsentsModule,
    ImportsModule,
    NotificationsModule,
    CampaignsModule,
    IndicatorsModule,
  ],
  controllers: [HealthController],
  // Filtro global registrado por inyección para que Nest le pase el AlertService.
  providers: [
    HealthRepository,
    HealthService,
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule implements NestModule {
  /** Registra el contexto antes de que cualquier ruta procese la petición. */
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
