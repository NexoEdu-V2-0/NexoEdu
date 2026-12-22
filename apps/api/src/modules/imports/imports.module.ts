import { Module } from '@nestjs/common';
import { AuthModule } from '../../core/auth/auth.module';
import { CatalogsModule } from '../../core/catalogs/catalogs.module';
import { QueueModule } from '../../infrastructure/queue/queue.module';
import { TenantSchemaModule } from '../../tenant-platform/tenant-schema.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { StudentsModule } from '../students/students.module';
import { ImportFileTooLargeInterceptor } from './import-file-too-large.interceptor';
import { ImportInvitationsRepository } from './import-invitations.repository';
import { ImportInvitationsService } from './import-invitations.service';
import { ImportJobsProcessor } from './import-jobs.processor';
import { ImportJobsQueue } from './import-jobs.queue';
import { ImportsController } from './imports.controller';
import { ImportsRepository } from './imports.repository';
import { ImportsService } from './imports.service';

/** Carga masiva de estudiantes (plantilla, validación, confirmación, cola e invitaciones). */
@Module({
  // StudentsModule exporta StudentIdentityService (documentos y correos ya usados), el writer de
  // identidades y el historial; AuthModule, las invitaciones. Correo y auditoría son globales.
  imports: [
    AuthModule,
    CatalogsModule,
    NotificationsModule,
    QueueModule,
    StudentsModule,
    TenantSchemaModule,
  ],
  controllers: [ImportsController],
  providers: [
    ImportsService,
    ImportsRepository,
    ImportInvitationsService,
    ImportInvitationsRepository,
    ImportFileTooLargeInterceptor,
    ImportJobsQueue,
    ImportJobsProcessor,
  ],
})
export class ImportsModule {}
