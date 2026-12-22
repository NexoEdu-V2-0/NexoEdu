import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { CampaignsModule } from '../campaigns/campaigns.module';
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
  imports: [CampaignsModule, ScheduleModule.forRoot()],
  controllers: [IndicatorsController],
  providers: [
    IndicatorsRepository,
    IndicatorsService,
    MetricsRepository,
    MetricsRunner,
    MetricsScheduler,
  ],
  exports: [MetricsRunner],
})
export class IndicatorsModule {}
