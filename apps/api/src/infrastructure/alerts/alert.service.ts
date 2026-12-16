import { randomUUID } from 'node:crypto';
import { Logger, type OnModuleInit } from '@nestjs/common';
import type { AlertsConfig } from '../../config/env';
import type { MailService } from '../mail/mail.service';
import type { QueueService } from '../queue/queue.service';
import {
  ALERT_COOLDOWN_MINUTES,
  buildAlertDetail,
  hasReachedThreshold,
  isCooldownOver,
  trimToWindow,
} from './alert.rules';
import type { SecurityEventType } from './alert.types';

/**
 * Cuenta eventos de seguridad en una ventana deslizante y, al pasar el umbral,
 * avisa por correo al equipo (HU-74).
 *
 * Con Redis los contadores y la pausa viven ahí, así que valen aunque haya
 * varias instancias de la API. Sin Redis se cuentan en memoria del proceso
 * (suficiente para una sola instancia y para desarrollo).
 */
export class AlertService implements OnModuleInit {
  private readonly logger = new Logger('Alerts');
  private readonly memoryEvents = new Map<SecurityEventType, number[]>();
  private readonly memoryLastSent = new Map<SecurityEventType, number>();

  /**
   * @param queues da la conexión Redis compartida, si existe.
   * @param getMail entrega el `MailService`. Es una función y no el servicio
   *   directo porque `MailService` también necesita a `AlertService` (el worker
   *   avisa de los correos fallidos): así se evita la dependencia circular.
   * @param config correo destino, ventana y umbrales.
   * @param now reloj, para las pruebas.
   */
  constructor(
    private readonly queues: Pick<QueueService, 'connection' | 'isEnabled'>,
    private readonly getMail: () => Pick<MailService, 'send'>,
    private readonly config: AlertsConfig,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Avisa una sola vez en el arranque si no hay correo y las alertas están apagadas. */
  onModuleInit(): void {
    if (!this.config.emailTo) {
      this.logger.warn('ALERT_EMAIL_TO sin configurar. Las alertas de seguridad están apagadas.');
    }
  }

  /**
   * Registra un evento y envía la alerta si se pasó el umbral y no hay pausa activa.
   * Nunca lanza: una alerta rota no puede tumbar un login ni el filtro de errores.
   * @param type tipo de evento de seguridad.
   */
  async recordSecurityEvent(type: SecurityEventType): Promise<void> {
    const { emailTo } = this.config;
    if (!emailTo) return;

    try {
      const count = await this.countEvent(type);
      if (!hasReachedThreshold(count, this.thresholdFor(type))) return;
      if (!(await this.takeCooldown(type))) return;

      const { windowMinutes } = this.config;
      this.logger.warn(
        `Alerta de seguridad [${type}]: ${count} eventos en los últimos ${windowMinutes} minutos.`,
      );
      await this.getMail().send({
        to: emailTo,
        template: 'SECURITY_ALERT',
        data: {
          eventType: type,
          detail: buildAlertDetail(type, count, windowMinutes, this.now()),
        },
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'error desconocido';
      this.logger.error(`No se pudo procesar la alerta [${type}]: ${reason}`);
    }
  }

  /** Suma el evento a la ventana y devuelve cuántos hay dentro de ella. */
  private async countEvent(type: SecurityEventType): Promise<number> {
    const nowMs = this.now().getTime();
    const windowMs = this.config.windowMinutes * 60_000;
    const redis = this.queues.isEnabled() ? this.queues.connection : null;

    if (redis) {
      const key = `alerts:events:${type}`;
      // El id único evita que dos eventos en el mismo milisegundo se pisen en el sorted set.
      const results = await redis
        .multi()
        .zadd(key, nowMs, `${nowMs}:${randomUUID()}`)
        .zremrangebyscore(key, 0, nowMs - windowMs)
        .zcard(key)
        .pexpire(key, windowMs)
        .exec();
      const count = results?.[2]?.[1];
      if (typeof count !== 'number') throw new Error('Redis no devolvió el conteo de eventos.');
      return count;
    }

    const recent = trimToWindow(
      this.memoryEvents.get(type) ?? [],
      nowMs,
      this.config.windowMinutes,
    );
    recent.push(nowMs);
    this.memoryEvents.set(type, recent);
    return recent.length;
  }

  /** Intenta tomar la pausa del tipo. Devuelve `true` solo si toca enviar la alerta. */
  private async takeCooldown(type: SecurityEventType): Promise<boolean> {
    const nowMs = this.now().getTime();
    const redis = this.queues.isEnabled() ? this.queues.connection : null;

    if (redis) {
      // NX: si la llave ya existe seguimos en pausa y otra instancia ya avisó.
      const reply = await redis.set(
        `alerts:cooldown:${type}`,
        '1',
        'PX',
        ALERT_COOLDOWN_MINUTES * 60_000,
        'NX',
      );
      return reply === 'OK';
    }

    if (!isCooldownOver(this.memoryLastSent.get(type), nowMs)) return false;
    this.memoryLastSent.set(type, nowMs);
    return true;
  }

  /** Umbral configurado para cada tipo de evento. */
  private thresholdFor(type: SecurityEventType): number {
    const thresholds: Record<SecurityEventType, number> = {
      LOGIN_FAILED: this.config.failedLoginThreshold,
      CROSS_TENANT_DENIED: this.config.crossTenantThreshold,
      SERVER_ERROR: this.config.serverErrorThreshold,
      MAIL_FAILED: this.config.mailFailedThreshold,
    };
    return thresholds[type];
  }
}
