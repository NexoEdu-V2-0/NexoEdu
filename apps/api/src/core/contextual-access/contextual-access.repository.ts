import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/core/client';
import { CorePrismaService } from '../prisma/core-prisma.service';

/** Datos de una sesión nueva. */
export interface NewAccessSession {
  superAdminId: string;
  tenantId: string;
  reason: string;
  expiresAt: Date;
}

/** Acceso a `public.tenant_access_sessions`. Solo consultas, sin reglas. */
@Injectable()
export class ContextualAccessRepository {
  constructor(private readonly prisma: CorePrismaService) {}

  /** Devuelve el estado del colegio, o null si no existe. */
  findTenant(id: string) {
    return this.prisma.tenant.findUnique({ where: { id }, select: { status: true } });
  }

  /**
   * En una sola transacción cierra la sesión abierta del superadmin, crea la nueva
   * y ejecuta `record`, para que no quede un acceso sin su registro de auditoría.
   */
  async replaceOpenSession(
    session: NewAccessSession,
    now: Date,
    record: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.tenantAccessSession.updateMany({
        where: { superAdminId: session.superAdminId, closedAt: null },
        data: { closedAt: now },
      });
      await tx.tenantAccessSession.create({ data: session });
      await record(tx);
    });
  }

  /** Cierra la sesión abierta del superadmin y devuelve la que cerró (ninguna o una). */
  closeOpenSession(superAdminId: string, now: Date) {
    return this.prisma.tenantAccessSession.updateManyAndReturn({
      where: { superAdminId, closedAt: null },
      data: { closedAt: now },
      select: { id: true, tenantId: true },
    });
  }

  /** La sesión sin cerrar de un superadmin activo para ese colegio, si existe. */
  findOpenSession(superAdminId: string, tenantId: string) {
    return this.prisma.tenantAccessSession.findFirst({
      where: {
        superAdminId,
        tenantId,
        closedAt: null,
        superAdmin: { status: 'ACTIVE', isSuperAdmin: true },
      },
      select: {
        expiresAt: true,
        closedAt: true,
        tenant: { select: { id: true, schemaName: true, status: true } },
      },
    });
  }
}
