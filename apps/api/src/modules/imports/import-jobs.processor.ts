import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Worker, type Job } from 'bullmq';
import { runWithRequestContext } from '../../common/context/request-context';
import { QUEUES } from '../../infrastructure/queue/queue.constants';
import { QueueService } from '../../infrastructure/queue/queue.service';
import { TenantSchemaService } from '../../tenant-platform/tenant-schema.service';
import { IMPORT_JOBS, type ImportJobData } from './import-jobs.queue';
import { ImportsService } from './imports.service';

/** Lo mínimo que usamos del `Job` de BullMQ (así se prueba sin Redis). */
export interface ImportJobLike {
  name: string;
  data: ImportJobData;
  attemptsMade: number;
  opts: { attempts?: number };
  /** BullMQ lo llena solo cuando el trabajo ya no se va a reintentar. */
  finishedOn?: number | null;
}

/**
 * Worker de la cola `imports` (HU-39). Corre en el mismo proceso de la API; si no hay
 * Redis no arranca. Igual que el correo, creamos el `Worker` a mano y no con
 * `@Processor`, para que la API pueda arrancar sin Redis.
 */
@Injectable()
export class ImportJobsProcessor implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Imports');
  private worker: Worker<ImportJobData> | undefined;

  constructor(
    private readonly queues: QueueService,
    private readonly imports: ImportsService,
    private readonly tenantSchemas: TenantSchemaService,
  ) {}

  /** Arranca el worker si hay Redis. */
  onApplicationBootstrap(): void {
    const connection = this.queues.connection;
    if (!this.queues.isEnabled() || !connection) return;

    this.worker = new Worker<ImportJobData>(
      QUEUES.IMPORTS,
      (job: Job<ImportJobData>) => this.process(job),
      { connection },
    );
    this.worker.on('failed', (job) => {
      void this.handleFailed(job);
    });
    this.worker.on('error', () => undefined);
    this.logger.log('Cola de cargas activa');
  }

  /**
   * Valida o confirma el lote del trabajo, en el contexto de su colegio. Un choque de
   * datos ya deja el lote FAILED, así que no se reintenta.
   * @throws Error ante cualquier otra falla, para que BullMQ reintente.
   */
  async process(job: ImportJobLike): Promise<void> {
    const { batchId } = job.data;
    try {
      await this.inTenant(job.data, () =>
        job.name === IMPORT_JOBS.VALIDATE
          ? this.imports.runValidation(batchId)
          : this.imports.runConfirmation(batchId),
      );
    } catch (error) {
      if (error instanceof ConflictException) return;
      throw error;
    }
  }

  /** En el último intento fallido deja el lote en FAILED para que se pueda reintentar. */
  async handleFailed(job: ImportJobLike | undefined): Promise<void> {
    if (!job) return;
    // Un trabajo que se "atascó" (el proceso murió) falla sin gastar todos los intentos;
    // por eso también miramos finishedOn.
    if (!job.finishedOn && job.attemptsMade < (job.opts.attempts ?? 1)) return;
    this.logger.error(`No se pudo procesar una carga (${job.name}).`);
    try {
      await this.inTenant(job.data, () => this.imports.failByWorker(job.data.batchId));
    } catch {
      // El lote queda sin trabajo en la cola: la pantalla deja reintentarlo igual.
      this.logger.error('No se pudo marcar una carga como fallida.');
    }
  }

  /** Cierra el worker al apagar; espera a que termine el trabajo en curso. */
  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
  }

  /**
   * El worker no tiene petición: arma el contexto con el colegio y el usuario del
   * trabajo, igual que lo dejarían los guards.
   */
  private async inTenant(
    { tenantId, userId }: ImportJobData,
    work: () => Promise<void>,
  ): Promise<void> {
    const schemaName = await this.tenantSchemas.findSchemaName(tenantId);
    if (!schemaName) return;
    await runWithRequestContext(
      {
        correlationId: randomUUID(),
        ip: '',
        // Solo el administrador del colegio sube, confirma y reintenta cargas.
        user: { id: userId, role: 'INSTITUTION_ADMIN', tenantId, sessionId: '' },
        tenant: { id: tenantId, schemaName, accessMode: 'NORMAL' },
      },
      work,
    );
  }
}
