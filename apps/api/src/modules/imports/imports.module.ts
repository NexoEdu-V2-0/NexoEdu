import { Module } from '@nestjs/common';
import { CatalogsModule } from '../../core/catalogs/catalogs.module';
import { ImportsController } from './imports.controller';
import { ImportsService } from './imports.service';

/** Carga masiva de estudiantes (HU-36 plantilla; HU-37 y HU-38 llegan después). */
@Module({
  imports: [CatalogsModule],
  controllers: [ImportsController],
  providers: [ImportsService],
})
export class ImportsModule {}
