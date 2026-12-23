import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { CatalogsModule } from '../../core/catalogs/catalogs.module';
import { CampaignsModule } from '../campaigns/campaigns.module';
import { IndicatorsExportService } from './indicators-export.service';
import { IndicatorsController } from './indicators.controller';
import { IndicatorsRepository } from './indicators.repository';
import { IndicatorsService } from './indicators.service';
import { MetricsRunner } from './metrics-runner.service';
import { MetricsRepository } from './metrics.repository';
import { MetricsScheduler } from './metrics.scheduler';

/**
 * Indicadores de los tableros (HU-53): el cálculo diario (cron, script o
 * recálculo a mano) y los endpoints que leen lo ya calculado.
 */
@Module({
  imports: [CampaignsModule, CatalogsModule, ScheduleModule.forRoot()],
  controllers: [IndicatorsController],
  providers: [
    IndicatorsRepository,
    IndicatorsService,
    IndicatorsExportService,
    MetricsRepository,
    MetricsRunner,
    MetricsScheduler,
  ],
  exports: [MetricsRunner],
})
export class IndicatorsModule {}
