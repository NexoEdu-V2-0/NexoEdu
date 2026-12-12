import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/core/client';
import { RequestContext, type RequestContextData } from '../../common/context/request-context';
import type { AuditEntry } from './audit-action';
import { AuditRepository } from './audit.repository';
import { sanitizeAuditMetadata } from './audit.rules';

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
   * @throws el error de la base si no se pudo guardar: preferimos que la
   *   operación falle a que quede sin rastro.
   */
  async log(entry: AuditEntry): Promise<void> {
    const context = currentContext();
    await this.repository.create({
      action: entry.action,
      entityType: entry.entityType ?? null,
      entityId: entry.entityId ?? null,
      tenantId: entry.tenantId ?? context?.tenant?.id ?? null,
      actorUserId: context?.user?.id ?? null,
      actorRole: context?.user?.role ?? null,
      accessMode: context?.tenant?.accessMode ?? 'NORMAL',
      ip: context?.ip || null,
      correlationId: context?.correlationId ?? null,
      metadata: sanitizeAuditMetadata(entry.metadata) as Prisma.InputJsonValue | undefined,
    });
  }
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
