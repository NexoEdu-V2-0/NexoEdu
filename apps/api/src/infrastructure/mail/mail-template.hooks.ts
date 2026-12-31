import { Logger } from '@nestjs/common';
import type { MailMessage, MailTemplate } from './mail.types';

/** Datos de un correo: ids y textos que pinta la plantilla. */
export type MailData = Record<string, string>;

/** Puntos donde un módulo se engancha al envío de una plantilla. */
export interface MailTemplateHooks {
  /**
   * Completa los datos justo antes de enviar (por ejemplo, el enlace con su token).
   * @param to Destinatario, tal como quedó cuando se encoló el correo.
   * @returns lo que se suma a los datos, o null si el correo ya no hace falta.
   */
  prepare?(data: MailData, to: string): Promise<MailData | null>;
  /** El proveedor aceptó el correo (no quiere decir que llegó al buzón). */
  onSent?(data: MailData): Promise<void>;
  /** `prepare` decidió que el correo ya no hacía falta. */
  onSkipped?(data: MailData): Promise<void>;
  /** Falló un intento de entrega; puede que todavía queden reintentos. */
  onAttemptFailed?(data: MailData): Promise<void>;
  /** Ya no quedan reintentos. */
  onFailed?(data: MailData): Promise<void>;
}

/** Avisos que puede recibir un módulo (todo menos `prepare`). */
export type MailEvent = Exclude<keyof MailTemplateHooks, 'prepare'>;

/**
 * Registro de los hooks por plantilla. Lo comparten el modo directo de
 * `MailService` y el worker de la cola, así los dos se comportan igual.
 */
export class MailHookRegistry {
  private readonly logger = new Logger('Mail');
  private readonly hooks = new Map<MailTemplate, MailTemplateHooks[]>();

  /**
   * Suma los hooks de un módulo a una plantilla.
   * @throws Error si la plantilla ya tiene un `prepare`: con dos no se sabría cuál manda.
   */
  register(template: MailTemplate, hooks: MailTemplateHooks): void {
    const registered = this.hooks.get(template) ?? [];
    if (hooks.prepare && registered.some((other) => other.prepare)) {
      throw new Error(`La plantilla ${template} ya tiene un prepare registrado.`);
    }
    this.hooks.set(template, [...registered, hooks]);
  }

  /**
   * Arma el correo que de verdad se va a entregar, sin tocar el original (el
   * trabajo en Redis nunca guarda el enlace).
   * @returns el mensaje listo, o null si `prepare` dijo que ya no hace falta.
   */
  async prepare(message: MailMessage): Promise<MailMessage | null> {
    // Los trabajos encolados antes de HU-39 ya traen el enlace: se entregan tal cual.
    if (message.data.activationUrl) return message;
    const owner = this.hooks.get(message.template)?.find((hooks) => hooks.prepare);
    if (!owner?.prepare) return message;
    const prepared = await owner.prepare(message.data, message.to);
    return prepared === null ? null : { ...message, data: { ...message.data, ...prepared } };
  }

  /**
   * Avisa a todos los que escuchan la plantilla. Un aviso que falla solo queda
   * en el log: si tumbara el envío, BullMQ lo reintentaría y saldría repetido.
   */
  async notify(event: MailEvent, message: MailMessage): Promise<void> {
    for (const hooks of this.hooks.get(message.template) ?? []) {
      try {
        await hooks[event]?.(message.data);
      } catch {
        this.logger.error(`Falló un aviso ${event} del correo [${message.template}]`);
      }
    }
  }
}
