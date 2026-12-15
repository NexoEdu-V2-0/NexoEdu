import { Module } from '@nestjs/common';
import { CatalogsModule } from '../../core/catalogs/catalogs.module';
import { StudentsModule } from '../students/students.module';
import { ImportFileTooLargeInterceptor } from './import-file-too-large.interceptor';
import { ImportsController } from './imports.controller';
import { ImportsRepository } from './imports.repository';
import { ImportsService } from './imports.service';

/** Carga masiva de estudiantes (HU-36 plantilla, HU-37 validación; HU-38 llega después). */
@Module({
  // StudentsModule exporta StudentIdentityService: la validación consulta documentos y correos ya usados.
  imports: [CatalogsModule, StudentsModule],
  controllers: [ImportsController],
  providers: [ImportsService, ImportsRepository, ImportFileTooLargeInterceptor],
})
export class ImportsModule {}
