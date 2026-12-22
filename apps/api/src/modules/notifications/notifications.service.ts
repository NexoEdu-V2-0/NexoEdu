import { Injectable, NotFoundException } from '@nestjs/common';
import {
  ErrorCode,
  type NotificationItem,
  type NotificationListQuery,
  type PageResult,
  type UnreadCountResponse,
} from '@nexoedu/shared';
import type { Notification } from '../../generated/core/client';
import { NotificationsRepository } from './notifications.repository';
import {
  NOTIFY_MANY_CHUNK_SIZE,
  chunk,
  normalizeNotificationInput,
  type NotifyInput,
} from './notifications.rules';

/**
 * Notificaciones in-app (HU-50). Otros módulos (campañas, cargas) llaman
 * `notify` y `notifyMany`; el controlador solo deja leer y marcar las propias.
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly repository: NotificationsRepository) {}

  /**
   * Crea una notificación para una persona.
   * @param userId destinatario.
   * @param input contenido; `tenantId` va en `null` si no hay colegio.
   * @throws Error si el contenido no es válido (ver `normalizeNotificationInput`).
   */
  async notify(userId: string, input: NotifyInput): Promise<void> {
    const notification = normalizeNotificationInput(input);
    await this.repository.createMany([{ userId, ...notification }]);
  }

  /**
   * Crea la misma notificación para muchas personas. Quita los ids repetidos
   * e inserta en lotes de {@link NOTIFY_MANY_CHUNK_SIZE} en una transacción.
   * @param userIds destinatarios; si queda vacía no hace nada.
   * @param input contenido; `tenantId` va en `null` si no hay colegio.
   * @returns cuántas notificaciones se crearon.
   * @throws Error si el contenido no es válido (ver `normalizeNotificationInput`).
   */
  async notifyMany(userIds: readonly string[], input: NotifyInput): Promise<number> {
    const notification = normalizeNotificationInput(input);
    const uniqueIds = [...new Set(userIds)];

    if (!uniqueIds.length) return 0;
    return this.repository.createBatches(
      chunk(uniqueIds, NOTIFY_MANY_CHUNK_SIZE).map((batch) =>
        batch.map((userId) => ({ userId, ...notification })),
      ),
    );
  }

  /**
   * De estos usuarios, cuáles ya recibieron un recordatorio (manual o semanal)
   * desde una fecha. Lo usa el recordatorio semanal para no repetir.
   * @param userIds a quiénes revisar.
   * @param since desde cuándo mirar.
   */
  async listRemindedSince(userIds: readonly string[], since: Date): Promise<Set<string>> {
    const found = new Set<string>();
    for (const batch of chunk(userIds, NOTIFY_MANY_CHUNK_SIZE)) {
      for (const id of await this.repository.findRemindedSince(batch, since)) found.add(id);
    }
    return found;
  }

  /**
   * Página de notificaciones del usuario, la más reciente primero.
   * @param userId usuario autenticado: nunca viene del cliente.
   * @param query página y tamaño (máximo 100, lo valida el DTO).
   */
  async list(userId: string, query: NotificationListQuery): Promise<PageResult<NotificationItem>> {
    const { page, pageSize } = query;
    const { items, total } = await this.repository.findPage(
      userId,
      (page - 1) * pageSize,
      pageSize,
    );
    return { items: items.map(toItem), total, page, pageSize };
  }

  /** Cuántas notificaciones sin leer tiene el usuario. */
  async unreadCount(userId: string): Promise<UnreadCountResponse> {
    return { count: await this.repository.countUnread(userId) };
  }

  /**
   * Marca una notificación propia como leída. Es idempotente: si ya estaba
   * leída no cambia nada.
   * @throws NotFoundException (404) si no existe o es de otro usuario. Es 404 y
   *   no 403 para que nadie pueda adivinar qué ids existen.
   */
  async markRead(userId: string, id: string): Promise<void> {
    const found = await this.repository.markRead(id, userId);
    if (!found) {
      throw new NotFoundException({
        statusCode: 404,
        code: ErrorCode.NOT_FOUND,
        message: 'No encontramos esa notificación.',
      });
    }
  }
}

/** Convierte una fila de la base en el tipo del contrato (fechas en ISO 8601). */
function toItem(row: Notification): NotificationItem {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    link: row.link,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
