import { DelayedError } from 'bullmq';
import { Logger } from '@nestjs/common';
import type { AuditService } from '../../core/audit/audit.service';
import type { AlertService } from '../alerts/alert.service';
import { MailHookRegistry } from './mail-template.hooks';
import { dailyCounterKey, maskEmail, nextDailyWindow } from './mail.rules';
import type { MailMessage } from './mail.types';

/** Lo mínimo que usamos del `Job` de BullMQ (así se prueba sin Redis). */
export interface MailJobLike {
  data: MailMessage;
  attemptsMade: number;
  opts: { attempts?: number };
  moveToDelayed(timestamp: number, token?: string): Promise<void>;
}

/** Lo mínimo que usamos del cliente Redis para el contador diario. */
export interface DailyCounter {
  incr(key: string): Promise<number>;
  decr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
}

/** El contador vive 48 h: más que un día, para no perderlo a mitad de jornada. */
const COUNTER_TTL_SECONDS = 48 * 60 * 60;

/**
 * Lo que hace el worker con cada trabajo de la cola de correo: aplicar el
 * límite diario, entregar y, si se agotan los reintentos, dejar rastro.
 * Está separado de `MailService` para poder probarlo con un job y un Redis falsos.
 */
export class MailJobProcessor {
  private readonly logger = new Logger('Mail');

  /**
   * @param counter Redis, para el contador `mail:sent:<fecha Bogotá>`.
   * @param deliver entrega directa del correo (plantilla + adaptador).
   * @param audit auditoría de los fallos definitivos.
   * @param dailyLimit máximo de correos por día.
   * @param alerts cuenta los correos fallidos para avisar al equipo (HU-74).
   * @param now reloj, para las pruebas.
   * @param hooks hooks por plantilla que registraron los módulos.
   */
  constructor(
    private readonly counter: DailyCounter,
    private readonly deliver: (message: MailMessage) => Promise<void>,
    private readonly audit: Pick<AuditService, 'log'>,
    private readonly dailyLimit: number,
    private readonly alerts: Pick<AlertService, 'recordSecurityEvent'>,
    private readonly now: () => Date = () => new Date(),
    private readonly hooks: MailHookRegistry = new MailHookRegistry(),
  ) {}

  /**
   * Procesa un trabajo. Si ya se alcanzó el límite del día, lo reprograma para
   * mañana a las 00:05 (Bogotá) sin gastar un reintento.
   * @throws DelayedError cuando el trabajo se reprogramó (BullMQ lo espera así).
   * @throws Error si el proveedor falla; BullMQ reintenta con espera exponencial.
   */
  async process(job: MailJobLike, token?: string): Promise<void> {
    const now = this.now();
    const key = dailyCounterKey(now);
    const sentToday = await this.counter.incr(key);
    if (sentToday === 1) await this.counter.expire(key, COUNTER_TTL_SECONDS);

    if (sentToday > this.dailyLimit) {
      // Devolvemos el cupo que acabamos de tomar: este correo no salió hoy.
      await this.counter.decr(key);
      await job.moveToDelayed(nextDailyWindow(now).getTime(), token);
      throw new DelayedError();
    }

    // `prepare` va después del cupo: un correo reprogramado para mañana no debe
    // emitir hoy un token que se vencería esperando.
    let message: MailMessage | null;
    try {
      message = await this.hooks.prepare(job.data);
    } catch (error) {
      await this.counter.decr(key).catch(() => undefined);
      throw error;
    }
    if (message === null) {
      await this.counter.decr(key).catch(() => undefined);
      await this.hooks.notify('onSkipped', job.data);
      return;
    }

    try {
      await this.deliver(message);
    } catch (error) {
      // No salió: el cupo del día no se gasta.
      await this.counter.decr(key).catch(() => undefined);
      await this.hooks.notify('onAttemptFailed', job.data);
      throw error;
    }
    await this.hooks.notify('onSent', job.data);
  }

  /**
   * Se llama cuando un trabajo falla. Solo en el último intento deja auditoría
   * y log; los intentos intermedios los reintenta BullMQ sin ruido.
   * Nunca guarda destinatario completo ni datos de la plantilla.
   */
  async handleFailed(job: MailJobLike | undefined): Promise<void> {
    if (!job || job.attemptsMade < (job.opts.attempts ?? 1)) return;
    const { template, to } = job.data;
    this.logger.error(`No se pudo enviar el correo [${template}] a ${maskEmail(to)}`);
    await this.hooks.notify('onFailed', job.data);
    try {
      await this.audit.log({ action: 'MAIL_FAILED', entityType: 'mail', metadata: { template } });
    } catch {
      // Un fallo de auditoría no debe tumbar el worker.
      this.logger.error('No se pudo registrar la auditoría del correo fallido');
    }
    // Si fallara la propia alerta (Brevo caído) y la contáramos, se haría un bucle.
    if (template !== 'SECURITY_ALERT') await this.alerts.recordSecurityEvent('MAIL_FAILED');
  }
}
