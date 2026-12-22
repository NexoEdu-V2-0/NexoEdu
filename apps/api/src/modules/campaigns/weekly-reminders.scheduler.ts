import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { loadRemindersConfig } from '../../config/env';
import { WeeklyRemindersService } from './weekly-reminders.service';

const JOB_NAME = 'weekly-reminders';

/**
 * Programa el recordatorio semanal dentro de la API si `REMINDERS_CRON` tiene valor.
 * El `SchedulerRegistry` sale de `ScheduleModule.forRoot()`, que ya registra
 * IndicatorsModule y es global.
 */
@Injectable()
export class WeeklyRemindersScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WeeklyRemindersScheduler.name);
  private job?: CronJob;

  constructor(
    private readonly registry: SchedulerRegistry,
    private readonly reminders: WeeklyRemindersService,
  ) {}

  /** @throws Error si la expresión de `REMINDERS_CRON` no es válida. */
  onModuleInit(): void {
    const { cron } = loadRemindersConfig();
    if (!cron) return;
    // En UTC para que no dependa de la zona del servidor.
    this.job = new CronJob(cron, () => void this.runSafely(), null, false, 'UTC');
    this.registry.addCronJob(JOB_NAME, this.job);
    this.job.start();
    this.logger.log(`Recordatorios semanales programados (${cron}, UTC)`);
  }

  onModuleDestroy(): void {
    void this.job?.stop();
  }

  private async runSafely(): Promise<void> {
    try {
      const result = await this.reminders.run();
      this.logger.log(`Recordatorios semanales: ${JSON.stringify(result)}`);
    } catch (error) {
      const reason = error instanceof Error ? error.name : 'desconocido';
      this.logger.error(`Fallaron los recordatorios semanales (${reason})`);
    }
  }
}
