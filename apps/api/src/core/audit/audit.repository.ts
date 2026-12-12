import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/core/client';
import { CorePrismaService } from '../prisma/core-prisma.service';

/**
 * Escribe en `public.audit_logs`. Solo inserta: la auditoría nunca se edita
 * ni se borra (Ley 1581).
 */
@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: CorePrismaService) {}

  /**
   * Guarda un registro de auditoría.
   * @param data fila ya armada por AuditService.
   */
  async create(data: Prisma.AuditLogUncheckedCreateInput): Promise<void> {
    await this.prisma.auditLog.create({ data });
  }
}
