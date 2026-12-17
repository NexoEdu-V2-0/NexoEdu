import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { Queue, Worker, type Job } from 'bullmq';
import { AuditService } from '../../core/audit/audit.service';
import { AlertService } from '../alerts/alert.service';
import { QUEUES } from '../queue/queue.constants';
import { QueueService } from '../queue/queue.service';
import { MailJobProcessor } from './mail-job.processor';
import { dailyCounterKey } from './mail.rules';
import { renderMail } from './templates';
import type { MailAdapter, MailMessage } from './mail.types';

/** Opciones de cada correo en cola: 3 intentos, esperando 30 s, 60 s… entre ellos. */
const JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 30_000 },
  removeOnComplete: true,
  removeOnFail: { count: 500 },
} as const;
const REMINDER_RETENTION = { age: 86_400 };

/**
 * Envío de correos (contratos.md §7). Los demás módulos inyectan esta clase y
 * solo llaman `send()`; qué proveedor hay detrás lo decide `MAIL_PROVIDER`
 * en `MailModule`.
 *
 * Con Redis, `send()` encola y un worker del mismo proceso entrega (con
 * reintentos y límite diario). Sin Redis entrega directo y deja que el error
 * llegue a quien llamó.
 *
 * Ojo con el worker: no usamos `@Processor` de `@nestjs/bullmq` porque ese
 * decorador crea el Worker siempre, y sin Redis la API tiene que arrancar igual
 * (QueueModule le pasa una conexión "falsa" que nunca conecta y llenaría el log
 * de errores). Creamos la `Queue` y el `Worker` a mano en `onModuleInit`, solo
 * si `QueueService.isEnabled()`, y los cerramos al apagar.
 */
@Injectable()
export class MailService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('Mail');
  private queue: Queue<MailMessage> | undefined;
  private worker: Worker<MailMessage> | undefined;

  constructor(
    private readonly queues: QueueService,
    private readonly adapter: MailAdapter,
    private readonly audit: AuditService,
    private readonly dailyLimit: number,
    private readonly alerts: Pick<AlertService, 'recordSecurityEvent'>,
  ) {}

  /** Crea la cola y el worker si hay Redis; si no, deja el modo directo. */
  onModuleInit(): void {
    const connection = this.queues.connection;
    if (!this.queues.isEnabled() || !connection) return;

    const processor = new MailJobProcessor(
      connection,
      (message) => this.deliverNow(message),
      this.audit,
      this.dailyLimit,
      this.alerts,
    );
    // BullMQ duplica la conexión para las lecturas bloqueantes del worker; la
    // compartida ya trae maxRetriesPerRequest: null, que BullMQ exige.
    this.queue = new Queue<MailMessage>(QUEUES.MAIL, { connection });
    this.worker = new Worker<MailMessage>(
      QUEUES.MAIL,
      (job: Job<MailMessage>, token?: string) => processor.process(job, token),
      { connection },
    );
    this.worker.on('failed', (job) => {
      void processor.handleFailed(job);
    });
    // Sin listener, un error de Redis tumbaría el proceso.
    this.queue.on('error', () => undefined);
    this.worker.on('error', () => undefined);
    this.logger.log('Cola de correo activa');
  }

  /**
   * Envía un correo: lo encola si hay Redis, o lo entrega directo si no.
   * @param message destinatario, plantilla y datos.
   * @throws Error (solo en modo directo) si el proveedor no pudo recibir el correo.
   */
  async send(message: MailMessage): Promise<void> {
    if (this.queue && this.queues.isEnabled()) {
      await this.queue.add(message.template, message, JOB_OPTIONS);
      return;
    }
    await this.deliverNow(message);
  }

  /**
   * Encola un recordatorio con su clave de deduplicación o lo envía directo.
   * @returns true si se encoló, false si se entregó sin Redis.
   * @throws si la cola o el proveedor directo rechazan el correo.
   */
  async sendReminder(message: MailMessage, jobId: string): Promise<boolean> {
    if (!this.queue || !this.queues.isEnabled()) {
      await this.deliverNow(message);
      return false;
    }
    // La clave debe seguir en Redis durante el día, incluso tras completar el envío.
    await this.queue.add(message.template, message, {
      ...JOB_OPTIONS,
      jobId,
      removeOnComplete: REMINDER_RETENTION,
      removeOnFail: REMINDER_RETENTION,
    });
    return true;
  }

  /** Cuántos correos esperan: en cola, priorizados o reprogramados por el límite. 0 sin Redis. */
  async getPendingCount(): Promise<number> {
    if (!this.queue) return 0;
    const counts = await this.queue.getJobCounts('waiting', 'delayed', 'prioritized');
    return Object.values(counts).reduce((total, count) => total + count, 0);
  }

  /**
   * Cuántos correos más pueden salir hoy según el límite diario (`MAIL_DAILY_LIMIT`).
   * Resta los ya enviados hoy y los que esperan en la cola.
   * @returns el cupo que queda hoy, o `null` sin Redis: en modo directo no hay tope.
   */
  async getRemainingToday(): Promise<number | null> {
    const connection = this.queues.connection;
    if (!this.queue || !connection) return null;
    const sentToday = Number(await connection.get(dailyCounterKey(new Date()))) || 0;
    // Contamos todo lo pendiente, también lo reprogramado para mañana. Así el
    // pronóstico se queda corto antes que prometer correos que no van a salir hoy.
    const pending = await this.getPendingCount();
    return Math.max(0, this.dailyLimit - sentToday - pending);
  }

  /** Cuántos correos fallidos conserva la cola. Devuelve 0 sin Redis. */
  async getFailedCount(): Promise<number> {
    return this.queue ? this.queue.getFailedCount() : 0;
  }

  /** Cierra el worker y la cola al apagar (la conexión la cierra QueueService). */
  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }

  /** Renderiza la plantilla y la entrega al adaptador, sin pasar por la cola. */
  private deliverNow(message: MailMessage): Promise<void> {
    return this.adapter.deliver({ message, rendered: renderMail(message.template, message.data) });
  }
}
