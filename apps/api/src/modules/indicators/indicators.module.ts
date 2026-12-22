import { Module } from '@nestjs/common';
import { CampaignsModule } from '../campaigns/campaigns.module';
import { MetricsRunner } from './metrics-runner.service';
import { MetricsRepository } from './metrics.repository';

/**
 * Indicadores de los tableros (HU-53). Por ahora solo calcula y guarda las
 * métricas; MetricsRunner se exporta para el cron y los endpoints.
 */
@Module({
  imports: [CampaignsModule],
  providers: [MetricsRepository, MetricsRunner],
  exports: [MetricsRunner],
})
export class IndicatorsModule {}
