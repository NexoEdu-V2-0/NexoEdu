import { Injectable } from '@nestjs/common';
import type { ImportInvitationStatus } from '@nexoedu/shared';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import type { InvitationGroup } from './import-invitations.rules';
import type { ImportTransaction } from './imports.repository';

/** Invitación que se puede volver a enviar. */
export interface RetryableInvitation {
  id: string;
  userId: string;
  status: ImportInvitationStatus;
  attempts: number;
  updatedAt: Date;
}

/** Filas de `import_invitations` del colegio del contexto actual. */
@Injectable()
export class ImportInvitationsRepository {
  constructor(private readonly tenants: TenantPrismaFactory) {}

  /** Una invitación PENDING por cuenta creada, en la misma transacción que la crea. */
  async createPending(tx: ImportTransaction, batchId: string, userIds: string[]): Promise<void> {
    await tx.importInvitation.createMany({
      data: userIds.map((userId) => ({ batchId, userId, status: 'PENDING' })),
    });
  }

  /** Cuántas hay por lote y estado, en una sola consulta agrupada. */
  async countByStatus(batchIds: string[]): Promise<InvitationGroup[]> {
    const groups = await this.tenants.forCurrentTenant().importInvitation.groupBy({
      by: ['batchId', 'status'],
      where: { batchId: { in: batchIds } },
      _count: { _all: true },
      _max: { sentAt: true },
    });
    return groups.map((group) => ({
      batchId: group.batchId,
      status: group.status,
      count: group._count._all,
      lastSentAt: group._max.sentAt,
    }));
  }

  /**
   * Cierra una invitación que seguía PENDING. La condición evita que un aviso
   * repetido o atrasado pise un resultado que ya quedó.
   */
  async close(
    batchId: string,
    userId: string,
    status: Exclude<ImportInvitationStatus, 'PENDING'>,
  ): Promise<void> {
    await this.tenants.forCurrentTenant().importInvitation.updateMany({
      where: { batchId, userId, status: 'PENDING' },
      data: { status, sentAt: status === 'SENT' ? new Date() : null },
    });
  }

  /** Las que fallaron o siguen pendientes en un lote. */
  findRetryable(batchId: string): Promise<RetryableInvitation[]> {
    return this.tenants.forCurrentTenant().importInvitation.findMany({
      where: { batchId, status: { in: ['FAILED', 'PENDING'] } },
      select: { id: true, userId: true, status: true, attempts: true, updatedAt: true },
    });
  }

  /**
   * Último cambio entre todas las invitaciones del lote, en cualquier estado. Si es
   * reciente, hay un envío en marcha. Null si el lote no tiene invitaciones.
   */
  async findLastActivity(batchId: string): Promise<Date | null> {
    const { _max } = await this.tenants.forCurrentTenant().importInvitation.aggregate({
      where: { batchId },
      _max: { updatedAt: true },
    });
    return _max.updatedAt;
  }

  /**
   * Reclama una invitación para reenviarla, solo si sigue como se leyó. El cambio
   * renueva `updated_at` (`@updatedAt`), así otro clic no la toma mientras se encola.
   * @returns true si este llamador se quedó con ella.
   */
  async claim({ id, status, attempts }: RetryableInvitation): Promise<boolean> {
    const { count } = await this.tenants.forCurrentTenant().importInvitation.updateMany({
      where: { id, status, attempts },
      data: { status: 'PENDING', attempts: attempts + 1 },
    });
    return count === 1;
  }
}
