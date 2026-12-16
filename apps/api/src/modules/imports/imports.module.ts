import { Module } from '@nestjs/common';
import { AuthModule } from '../../core/auth/auth.module';
import { CatalogsModule } from '../../core/catalogs/catalogs.module';
import { StudentsModule } from '../students/students.module';
import { ImportFileTooLargeInterceptor } from './import-file-too-large.interceptor';
import { ImportsController } from './imports.controller';
import { ImportsRepository } from './imports.repository';
import { ImportsService } from './imports.service';

/** Carga masiva de estudiantes (HU-36 plantilla, HU-37 validación; HU-38 confirmación). */
@Module({
  // StudentsModule exporta StudentIdentityService (documentos y correos ya usados), el writer de
  // identidades y el historial; AuthModule, las invitaciones. Correo y auditoría son globales.
  imports: [AuthModule, CatalogsModule, StudentsModule],
  controllers: [ImportsController],
  providers: [ImportsService, ImportsRepository, ImportFileTooLargeInterceptor],
})
export class ImportsModule {}
