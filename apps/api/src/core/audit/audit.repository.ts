import { Injectable } from '@nestjs/common';
import type { AuditAction } from '@nexoedu/shared';
import type { Prisma } from '../../generated/core/client';
import { CorePrismaService } from '../prisma/core-prisma.service';
import type { AuditLogRow, CreatedAtRange } from './audit.rules';

/**
 * Escribe y lee `public.audit_logs`. Solo inserta: la auditoría nunca se edita
 * ni se borra (Ley 1581); un trigger de la base lo garantiza.
 */
@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: CorePrismaService) {}

  /**
   * Guarda un registro de auditoría.
   * @param data fila ya armada por AuditService.
   * @param db cliente de la transacción cuando se audita un cambio atómico.
   */
  async create(
    data: Prisma.AuditLogUncheckedCreateInput,
    db: Pick<Prisma.TransactionClient, 'auditLog'> = this.prisma,
  ): Promise<void> {
    await db.auditLog.create({ data });
  }

  /**
   * Cuántas veces una cuenta tiene registrada una acción desde una fecha.
   * @param action acción auditada.
   * @param actorUserId cuenta que la hizo.
   * @param since inicio de la ventana (incluido).
   */
  countRecent(action: AuditAction, actorUserId: string, since: Date): Promise<number> {
    return this.prisma.auditLog.count({
      where: { action, actorUserId, createdAt: { gte: since } },
    });
  }

  /**
   * Una página de la auditoría, de la más reciente a la más antigua.
   * @param filters filtros opcionales ya traducidos (rango en UTC).
   * @param skip filas a saltar.
   * @param take filas a traer.
   * @returns las filas y el total que cumple los filtros.
   */
  async findPage(
    filters: { tenantId?: string; action?: AuditAction; createdAt: CreatedAtRange },
    skip: number,
    take: number,
  ): Promise<{ rows: AuditLogRow[]; total: number }> {
    const where: Prisma.AuditLogWhereInput = {
      tenantId: filters.tenantId,
      action: filters.action,
      createdAt: filters.createdAt,
    };
    // `id` desempata filas con la misma fecha para que las páginas no se repitan.
    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { rows, total };
  }

  /**
   * Correos de los usuarios indicados. No hay FK en `audit_logs`, por eso se
   * buscan aparte.
   * @param ids ids de usuario.
   */
  async findUserEmails(ids: string[]): Promise<Map<string, string>> {
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, email: true },
    });
    return new Map(users.map((user) => [user.id, user.email]));
  }

  /**
   * Nombres de los colegios indicados.
   * @param ids ids de colegio.
   */
  async findTenantNames(ids: string[]): Promise<Map<string, string>> {
    const tenants = await this.prisma.tenant.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    return new Map(tenants.map((tenant) => [tenant.id, tenant.name]));
  }
}
