import { Injectable } from '@nestjs/common';
import type { Notification, Prisma } from '../../generated/core/client';
import { CorePrismaService } from '../../core/prisma/core-prisma.service';

/** Lee y escribe `public.notifications`. Solo consultas: las reglas viven en el servicio. */
@Injectable()
export class NotificationsRepository {
  constructor(private readonly prisma: CorePrismaService) {}

  /**
   * Inserta varias notificaciones en una sola consulta.
   * @param rows filas ya validadas.
   * @returns cuántas se insertaron.
   */
  async createMany(rows: Prisma.NotificationCreateManyInput[]): Promise<number> {
    const result = await this.prisma.notification.createMany({ data: rows });
    return result.count;
  }

  /** Guarda todos los lotes de una notificación o revierte el envío completo. */
  async createBatches(batches: Prisma.NotificationCreateManyInput[][]): Promise<number> {
    const results = await this.prisma.$transaction(
      batches.map((data) => this.prisma.notification.createMany({ data })),
    );
    return results.reduce((total, result) => total + result.count, 0);
  }

  /**
   * Una página de notificaciones del usuario, la más reciente primero.
   * @param userId dueño de las notificaciones.
   * @param skip cuántas saltar.
   * @param take cuántas traer.
   */
  async findPage(
    userId: string,
    skip: number,
    take: number,
  ): Promise<{ items: Notification[]; total: number }> {
    const where = { userId };
    const [items, total] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        // El id desempata cuando varias nacen en el mismo instante (notifyMany),
        // así la paginación no repite ni salta filas.
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      this.prisma.notification.count({ where }),
    ]);
    return { items, total };
  }

  /** De estos usuarios, cuáles recibieron un recordatorio desde `since`. */
  async findRemindedSince(userIds: string[], since: Date): Promise<string[]> {
    const rows = await this.prisma.notification.findMany({
      where: { userId: { in: userIds }, type: 'CAMPAIGN_REMINDER', createdAt: { gte: since } },
      select: { userId: true },
      distinct: ['userId'],
    });
    return rows.map(({ userId }) => userId);
  }

  /** Cuenta las notificaciones sin leer del usuario. */
  countUnread(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }

  /**
   * Marca como leída una notificación del usuario, solo si aún no lo estaba
   * (así `read_at` conserva la fecha de la primera lectura).
   * @returns `true` si la notificación existe y es del usuario (estuviera leída o no);
   *   `false` si no existe o es de otra persona.
   */
  async markRead(id: string, userId: string): Promise<boolean> {
    const updated = await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    if (updated.count > 0) return true;
    // No actualizó nada: o ya estaba leída o no es suya. Miramos cuál de las dos.
    const existing = await this.prisma.notification.count({ where: { id, userId } });
    return existing > 0;
  }
}
