import { Injectable, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { QUEUES } from '../../infrastructure/queue/queue.constants';
import { QueueService } from '../../infrastructure/queue/queue.service';

/** Trabajos de la cola `imports`. */
export const IMPORT_JOBS = { VALIDATE: 'imports:validate', CONFIRM: 'imports:confirm' } as const;

/** Nombre de un trabajo de la cola `imports`. */
export type ImportJobName = (typeof IMPORT_JOBS)[keyof typeof IMPORT_JOBS];

/** Lo que viaja en el trabajo: solo ids, nada de datos personales. */
export interface ImportJobData {
  tenantId: string;
  userId: string;
  batchId: string;
}

/**
 * Tres intentos, como el correo. Al terminar (bien o mal) el trabajo se borra: así su
 * id solo existe mientras está esperando o corriendo.
 */
const JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 30_000 },
  removeOnComplete: true,
  removeOnFail: true,
} as const;

/**
 * Id del trabajo de un lote, uno por tipo (sin `:`, que BullMQ no admite). Como se
 * repite para el mismo lote y tipo, BullMQ ignora un segundo `add` mientras el primero
 * sigue vivo: un doble clic no encola dos veces. No pueden compartir id: la validación
 * guarda VALID un instante antes de que BullMQ borre su trabajo, y una confirmación
 * encolada justo ahí se ignoraría, dejando el lote en IMPORTING sin trabajo.
 */
function jobIdOf(name: ImportJobName, batchId: string): string {
  const kind = name === IMPORT_JOBS.VALIDATE ? 'validate' : 'confirm';
  return `import-${kind}-${batchId}`;
}

/**
 * La cola `imports` (HU-39). El worker está aparte, en `ImportJobsProcessor`, para que
 * el servicio de cargas pueda encolar sin depender de quien lo ejecuta.
 */
@Injectable()
export class ImportJobsQueue implements OnModuleInit, OnApplicationShutdown {
  private queue: Queue<ImportJobData> | undefined;

  constructor(private readonly queues: QueueService) {}

  /** Crea la cola si hay Redis; sin Redis todo se procesa en la misma petición. */
  onModuleInit(): void {
    const connection = this.queues.connection;
    if (!this.queues.isEnabled() || !connection) return;

    this.queue = new Queue<ImportJobData>(QUEUES.IMPORTS, { connection });
    // Sin listener, un error de Redis tumbaría el proceso.
    this.queue.on('error', () => undefined);
  }

  /** True si se puede encolar ahora mismo. */
  isEnabled(): boolean {
    return this.queue !== undefined && this.queues.isEnabled();
  }

  /**
   * Encola el trabajo de un lote.
   * @throws Error si no hay cola o Redis rechaza el trabajo.
   */
  async enqueue(name: ImportJobName, data: ImportJobData): Promise<void> {
    if (!this.queue) throw new Error('No hay cola de cargas.');
    await this.queue.add(name, data, { ...JOB_OPTIONS, jobId: jobIdOf(name, data.batchId) });
  }

  /**
   * Dice si el lote todavía tiene un trabajo de ese tipo esperando o corriendo.
   * @returns false sin cola o si el trabajo ya no existe.
   * @throws Error si Redis no responde.
   */
  async hasLiveJob(name: ImportJobName, batchId: string): Promise<boolean> {
    if (!this.queue) return false;
    return Boolean(await this.queue.getJob(jobIdOf(name, batchId)));
  }

  /** Cierra la cola al apagar (la conexión la cierra QueueService). */
  async onApplicationShutdown(): Promise<void> {
    await this.queue?.close();
  }
}
