import { Injectable } from '@nestjs/common';
import type { AuditAction, AuditLogItem, ListAuditLogsQuery, PageResult } from '@nexoedu/shared';
import type { Prisma } from '../../generated/core/client';
import { RequestContext, type RequestContextData } from '../../common/context/request-context';
import type { AuditEntry } from './audit-action';
import { AuditRepository } from './audit.repository';
import { buildCreatedAtRange, sanitizeAuditMetadata, toAuditLogItem } from './audit.rules';

/**
 * Registro de acciones sensibles (login, alta de colegios, accesos negados…).
 *
 * Quien llama solo dice qué pasó; quién lo hizo, desde qué IP y con qué
 * correlationId lo toma este servicio del RequestContext. Así nadie tiene que
 * pasarlos a mano ni puede equivocarse al hacerlo.
 */
@Injectable()
export class AuditService {
  constructor(private readonly repository: AuditRepository) {}

  /**
   * Guarda una acción en la auditoría.
   * @param entry acción y datos opcionales (entidad, colegio, metadata sin datos sensibles).
   * @param tx transacción Core si la acción debe guardarse junto con el cambio.
   * @throws el error de la base si no se pudo guardar: preferimos que la
   *   operación falle a que quede sin rastro.
   */
  async log(entry: AuditEntry, tx?: Pick<Prisma.TransactionClient, 'auditLog'>): Promise<void> {
    const context = currentContext();
    const data: Prisma.AuditLogUncheckedCreateInput = {
      action: entry.action,
      entityType: entry.entityType ?? null,
      entityId: entry.entityId ?? null,
      tenantId: entry.tenantId ?? context?.tenant?.id ?? null,
      // Un login fallido no tiene sesión: quien llama puede indicar la cuenta a mano.
      actorUserId:
        entry.actorUserId !== undefined ? entry.actorUserId : (context?.user?.id ?? null),
      actorRole: context?.user?.role ?? null,
      accessMode: context?.tenant?.accessMode ?? 'NORMAL',
      ip: context?.ip || null,
      correlationId: context?.correlationId ?? null,
      metadata: sanitizeAuditMetadata(entry.metadata) as Prisma.InputJsonValue | undefined,
    };
    if (tx) await this.repository.create(data, tx);
    else await this.repository.create(data);
  }

  /**
   * Cuántas veces una cuenta hizo una acción hace poco. Sirve para frenar intentos
   * repetidos por cuenta sin guardar un contador aparte.
   * @param action acción auditada.
   * @param actorUserId cuenta que la hizo.
   * @param since inicio de la ventana.
   * @returns el número de registros desde esa fecha.
   */
  countRecent(action: AuditAction, actorUserId: string, since: Date): Promise<number> {
    return this.repository.countRecent(action, actorUserId, since);
  }

  /**
   * Una página de la auditoría para el superadmin, de la más reciente a la más antigua.
   * @param query paginación y filtros opcionales (colegio, acción, rango de fechas de Bogotá).
   * @returns la página con el correo del actor y el nombre del colegio ya resueltos.
   * @throws BadRequestException (400, `VALIDATION_FAILED`) si `from` es posterior a `to`.
   */
  async list(query: ListAuditLogsQuery): Promise<PageResult<AuditLogItem>> {
    const createdAt = buildCreatedAtRange(query.from, query.to);
    const { rows, total } = await this.repository.findPage(
      { tenantId: query.tenantId, action: query.action, createdAt },
      (query.page - 1) * query.pageSize,
      query.pageSize,
    );
    const userIds = unique(rows.map((row) => row.actorUserId));
    const tenantIds = unique(rows.map((row) => row.tenantId));
    const [emails, tenantNames] = await Promise.all([
      this.repository.findUserEmails(userIds),
      this.repository.findTenantNames(tenantIds),
    ]);
    return {
      items: rows.map((row) => toAuditLogItem(row, emails, tenantNames)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }
}

/** Ids sin repetir ni nulos. */
function unique(ids: (string | null)[]): string[] {
  return [...new Set(ids.filter((id): id is string => id !== null))];
}

/**
 * Contexto de la petición actual, o `undefined` si el log viene de un proceso
 * sin petición (por ejemplo, una tarea programada).
 */
function currentContext(): RequestContextData | undefined {
  try {
    return RequestContext.get();
  } catch {
    return undefined;
  }
}
