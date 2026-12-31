import { Injectable, Logger } from '@nestjs/common';
import { type TenantAdmin } from '@nexoedu/shared';
import { loadMailConfig } from '../../config/env';
import { MailService } from '../../infrastructure/mail/mail.service';
import { activationUrl } from '../../tenant-platform/provisioning/provisioning.rules';
import { AuditService } from '../audit/audit.service';
import { ACTIVATION_TOKEN_TTL_MS, OneTimeTokenService } from '../auth/one-time-token.service';
import type { CreateTenantAdminDto, UpdateTenantAdminStatusDto } from './dto/tenant-admin.dto';
import { adminAlreadyActivated, adminNotFound, conflict, tenantNotFound } from './tenants-errors';
import { TenantsRepository } from './tenants.repository';
import { decideAdminStatusAction, statusOnReactivation } from './tenants.rules';

/** Administradores de un colegio (HU-24): invitar, desactivar, reactivar y reenviar. */
@Injectable()
export class TenantAdminsService {
  private readonly logger = new Logger('TenantAdmins');

  constructor(
    private readonly repository: TenantsRepository,
    private readonly tokens: OneTimeTokenService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Crea la cuenta de un admin nuevo y le manda la invitación.
   * Si el correo no sale, la cuenta igual queda creada: se responde 201 y el
   * superadmin usa el reenvío. Así no hay que borrar una cuenta ya guardada
   * ni mostrar un error por una cuenta que sí existe.
   * @throws NotFoundException (404) si el colegio no existe.
   * @throws ConflictException (409) si el colegio no está ACTIVE o el correo ya tiene cuenta.
   */
  async create(tenantId: string, input: CreateTenantAdminDto): Promise<TenantAdmin> {
    const tenant = await this.repository.findSummary(tenantId);
    if (!tenant) throw tenantNotFound();
    if (tenant.status !== 'ACTIVE') {
      throw conflict('La institución debe estar lista antes de agregarle administradores.');
    }
    // Igual que en el alta del colegio: el admin siempre es una cuenta nueva,
    // por la regla de una sola membresía activa.
    if (await this.repository.emailExists(input.email)) {
      throw conflict('Ese correo ya tiene una cuenta en NexoEdu. Usa otro para el administrador.');
    }

    const admin = await this.repository.createAdmin(tenantId, input.email);
    try {
      await this.sendInvitation(admin.id, admin.email, tenant.name, tenantId);
    } catch (error) {
      // sendInvitation ya cerró el enlace. No auditamos ADMIN_INVITED porque
      // la invitación no salió.
      this.logger.warn(
        `No se pudo enviar la invitación al admin ${admin.id} de la institución ${tenantId}: ${
          error instanceof Error ? error.message : 'error desconocido'
        }`,
      );
    }
    return admin;
  }

  /**
   * Desactiva o reactiva a un admin del colegio. Pedir el estado actual no cambia nada.
   * @throws NotFoundException (404) si el colegio no existe o el usuario no es ni fue su admin.
   * @throws ConflictException (409) si al reactivar ya administra otro colegio.
   */
  async updateStatus(
    tenantId: string,
    userId: string,
    input: UpdateTenantAdminStatusDto,
  ): Promise<TenantAdmin> {
    if (!(await this.repository.findSummary(tenantId))) throw tenantNotFound();
    const admin = await this.repository.findAdminRelation(tenantId, userId);
    if (!admin) throw adminNotFound();

    const current: TenantAdmin = { id: admin.id, email: admin.email, status: admin.status };
    const action = decideAdminStatusAction({ requested: input.status, ...admin });

    if (action === 'DEACTIVATE') {
      await this.repository.deactivateAdmin(tenantId, userId);
      await this.audit.log({
        action: 'ADMIN_DEACTIVATED',
        entityType: 'user',
        entityId: userId,
        tenantId,
      });
      return { ...current, status: 'DISABLED' };
    }
    if (action === 'REACTIVATE') {
      const status = statusOnReactivation(admin.hasPassword);
      await this.repository.reactivateAdmin(tenantId, userId, status);
      await this.audit.log({
        action: 'ADMIN_REACTIVATED',
        entityType: 'user',
        entityId: userId,
        tenantId,
      });
      return { ...current, status };
    }
    if (action === 'BLOCKED_BY_OTHER_TENANT') {
      throw conflict('Esa cuenta ya administra otra institución.');
    }
    return current;
  }

  /**
   * Manda un enlace nuevo de activación; el anterior deja de servir.
   * @throws NotFoundException (404) si el colegio no existe o no es admin activo de él.
   * @throws ConflictException (409) si el colegio no está ACTIVE.
   * @throws GoneException (410) si la cuenta ya fue activada; no se envía correo.
   */
  async resendInvitation(tenantId: string, userId: string): Promise<void> {
    const tenant = await this.repository.findSummary(tenantId);
    if (!tenant) throw tenantNotFound();
    const admin = await this.repository.findAdminRelation(tenantId, userId);
    if (!admin?.hasActiveHere) throw adminNotFound();
    if (tenant.status !== 'ACTIVE') {
      throw conflict('La institución debe estar lista antes de reenviar invitaciones.');
    }
    if (admin.status !== 'PENDING_ACTIVATION') throw adminAlreadyActivated();

    // Aquí sí dejamos subir el error: el superadmin pidió enviar el correo
    // y tiene que saber si no salió.
    await this.sendInvitation(admin.id, admin.email, tenant.name, tenantId);
  }

  /**
   * Emite el enlace, manda el correo y audita. Si el correo falla, cierra el
   * enlace para no dejar uno vigente que nadie recibió, y relanza el error.
   */
  private async sendInvitation(
    userId: string,
    email: string,
    schoolName: string,
    tenantId: string,
  ): Promise<void> {
    const token = await this.tokens.issue(userId, 'ACTIVATION', ACTIVATION_TOKEN_TTL_MS);
    try {
      await this.mail.send({
        to: email,
        template: 'ADMIN_INVITATION',
        data: { schoolName, activationUrl: activationUrl(loadMailConfig().webBaseUrl, token) },
      });
    } catch (error) {
      await this.tokens.revokeAll(userId, 'ACTIVATION');
      throw error;
    }
    await this.audit.log({
      action: 'ADMIN_INVITED',
      entityType: 'user',
      entityId: userId,
      tenantId,
    });
  }
}
