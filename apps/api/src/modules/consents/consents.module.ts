import { Module } from '@nestjs/common';
import { CatalogsModule } from '../../core/catalogs/catalogs.module';
import { ConsentsController } from './consents.controller';
import { ConsentsRepository } from './consents.repository';
import { ConsentsService } from './consents.service';

/** Registra las rutas y exporta las consultas de consentimiento para la sesión. */
@Module({
  imports: [CatalogsModule],
  controllers: [ConsentsController],
  providers: [ConsentsRepository, ConsentsService],
  exports: [ConsentsService],
})
export class ConsentsModule {}
