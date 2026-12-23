import { Injectable } from '@nestjs/common';
import { AuditAction, type ContextualAccessSession } from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { TENANT_SCHEMA_PATTERN } from '../../tenant-platform/migrations/tenant-migration.rules';
import { AuditService } from '../audit/audit.service';
import { invalidReason, schoolNotActive, schoolNotFound } from './contextual-access.errors';
import { ContextualAccessRepository } from './contextual-access.repository';
import {
  isSessionActive,
  isValidReason,
  normalizeReason,
  sessionExpiresAt,
} from './contextual-access.rules';

/** Acceso temporal y de solo lectura del superadmin a los datos de un colegio (HU-21). */
@Injectable()
export class ContextualAccessService {
  constructor(
    private readonly repository: ContextualAccessRepository,
    private readonly audit: AuditService,
  ) {}

  /**
   * Abre una sesión para el superadmin de la petición y cierra la que tuviera.
   * @param tenantId colegio al que quiere entrar.
   * @param reason por qué necesita entrar; queda en la sesión, no en la auditoría.
   * @returns el colegio y el momento en que vence.
   * @throws BadRequestException (400) si el motivo no cumple el largo.
   * @throws NotFoundException (404) si el colegio no existe.
   * @throws ConflictException (409) si el colegio no está activo.
   */
  async open(tenantId: string, reason: string): Promise<ContextualAccessSession> {
    const { id: superAdminId } = RequestContext.getUserOrThrow();
    const cleanReason = normalizeReason(reason);
    if (!isValidReason(cleanReason)) throw invalidReason();

    const tenant = await this.repository.findTenant(tenantId);
    if (!tenant) throw schoolNotFound();
    if (tenant.status !== 'ACTIVE') throw schoolNotActive();

    const now = new Date();
    const expiresAt = sessionExpiresAt(now);
    await this.repository.replaceOpenSession(
      { superAdminId, tenantId, reason: cleanReason, expiresAt },
      now,
      (tx) =>
        this.audit.log(
          {
            action: AuditAction.CONTEXTUAL_ACCESS_OPENED,
            entityType: 'tenant',
            entityId: tenantId,
            tenantId,
            // El motivo es texto libre y podría traer datos personales: no va aquí.
            metadata: { expiresAt: expiresAt.toISOString() },
          },
          tx,
        ),
    );
    return { tenantId, expiresAt: expiresAt.toISOString() };
  }

  /** Cierra la sesión abierta del superadmin. Si no tiene ninguna, no hace nada. */
  async close(): Promise<void> {
    const { id: superAdminId } = RequestContext.getUserOrThrow();
    const [closed] = await this.repository.closeOpenSession(superAdminId, new Date());
    if (!closed) return;
    await this.audit.log({
      action: AuditAction.CONTEXTUAL_ACCESS_CLOSED,
      entityType: 'tenant',
      entityId: closed.tenantId,
      tenantId: closed.tenantId,
    });
  }

  /**
   * Para el TenantGuard: el colegio al que ese superadmin puede entrar ahora.
   * No se guarda en caché porque la sesión se puede cerrar en cualquier momento.
   * @returns id y schema del colegio, o null si no hay sesión vigente o el colegio no sirve.
   * @throws el error de Core si no responde; el guard lo trata como acceso denegado.
   */
  async findActiveTenant(userId: string, tenantId: string) {
    const session = await this.repository.findOpenSession(userId, tenantId);
    if (!session || !isSessionActive(session, new Date())) return null;
    const { id, schemaName, status } = session.tenant;
    if (status !== 'ACTIVE' || !TENANT_SCHEMA_PATTERN.test(schemaName)) return null;
    return { id, schemaName };
  }
}
