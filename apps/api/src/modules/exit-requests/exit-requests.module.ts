import { Module } from '@nestjs/common';
import { CatalogsModule } from '../../core/catalogs/catalogs.module';
import { TenantContextModule } from '../../tenant-platform/tenant-context.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { StudentsModule } from '../students/students.module';
import { ExitRequestNotifier } from './exit-request-notifier';
import { ExitRequestsController } from './exit-requests.controller';
import { ExitRequestsRepository } from './exit-requests.repository';
import { ExitRequestsService } from './exit-requests.service';
import { MyExitRequestsController } from './my-exit-requests.controller';

/**
 * Traslados y retiros de estudiantes (ADR 0017). La matrícula en el colegio nuevo no
 * está aquí: es el alta normal de `StudentsModule` o la carga masiva.
 */
@Module({
  imports: [CatalogsModule, NotificationsModule, StudentsModule, TenantContextModule],
  controllers: [MyExitRequestsController, ExitRequestsController],
  providers: [ExitRequestsService, ExitRequestsRepository, ExitRequestNotifier],
})
export class ExitRequestsModule {}
