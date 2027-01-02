import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { loadDocumentPurgeConfig } from '../../config/env';
import { DocumentPurgeService } from './document-purge.service';

const JOB_NAME = 'document-purge';

/** Programa el borrado de documentos viejos si `DOCUMENT_PURGE_CRON` tiene valor. */
@Injectable()
export class DocumentPurgeScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DocumentPurgeScheduler.name);
  private job?: CronJob;

  constructor(
    private readonly registry: SchedulerRegistry,
    private readonly purge: DocumentPurgeService,
  ) {}

  /** @throws Error si la expresión de `DOCUMENT_PURGE_CRON` no es válida. */
  onModuleInit(): void {
    const { cron } = loadDocumentPurgeConfig();
    if (!cron) return;
    // En UTC para que no dependa de la zona del servidor.
    this.job = new CronJob(cron, () => void this.runSafely(), null, false, 'UTC');
    this.registry.addCronJob(JOB_NAME, this.job);
    this.job.start();
    this.logger.log(`Borrado de documentos viejos programado (${cron}, UTC)`);
  }

  onModuleDestroy(): void {
    void this.job?.stop();
  }

  private async runSafely(): Promise<void> {
    try {
      const result = await this.purge.run();
      this.logger.log(`Documentos viejos: ${JSON.stringify(result)}`);
    } catch (error) {
      const reason = error instanceof Error ? error.name : 'desconocido';
      this.logger.error(`Falló el borrado de documentos viejos (${reason})`);
    }
  }
}
