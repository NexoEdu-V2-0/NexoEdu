import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { loadMetricsCron } from '../../config/env';
import { bogotaToday } from '../campaigns/eligibility.rules';
import { MetricsRunInProgressError, MetricsRunner } from './metrics-runner.service';
import { describeMetricsError } from './metrics.rules';

/** Cálculo diario de métricas dentro de la API (HU-53). */
@Injectable()
export class MetricsScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(MetricsScheduler.name);

  constructor(
    private readonly registry: SchedulerRegistry,
    private readonly runner: MetricsRunner,
  ) {}

  /**
   * Programa la tarea si METRICS_CRON tiene valor. Se registra a mano, y no con
   * `@Cron`, porque el horario viene del entorno y puede estar apagado.
   * @throws Error si METRICS_CRON no es una expresión válida.
   */
  onApplicationBootstrap(): void {
    const expression = loadMetricsCron();
    if (!expression) return;
    const job = CronJob.from({ cronTime: expression, timeZone: 'UTC', onTick: () => this.run() });
    this.registry.addCronJob('metrics', job);
    job.start();
  }

  /** Calcula hoy solo los colegios atrasados. Nunca lanza: nadie espera el resultado. */
  async run(): Promise<void> {
    try {
      await this.runner.runForDate(bogotaToday(new Date()), 'missing');
    } catch (error) {
      if (error instanceof MetricsRunInProgressError) {
        this.logger.log('Ya había un cálculo de métricas en curso; el cron no hace nada.');
        return;
      }
      this.logger.error(`Falló el cálculo programado: ${describeMetricsError(error)}`);
    }
  }
}
