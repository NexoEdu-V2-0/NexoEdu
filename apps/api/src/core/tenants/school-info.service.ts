import { Injectable } from '@nestjs/common';
import {
  AuditAction,
  Role,
  type MySchool,
  type SchoolInfo,
  type UpdateSchoolContactRequest,
} from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { StorageService } from '../../infrastructure/storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { tenantNotFound } from './tenants-errors';
import { TenantsRepository } from './tenants.repository';
import { changedTenantFields, toMySchool, toSchoolInfo, type MySchoolRow } from './tenants.rules';

/**
 * Datos del colegio de la sesión: los consulta el estudiante (HU-89) y el admin,
 * que además edita los de contacto (HU-99). El colegio siempre sale de la
 * membresía del usuario, así que nadie puede consultar ni tocar otro.
 */
@Injectable()
export class SchoolInfoService {
  constructor(
    private readonly repository: TenantsRepository,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  /**
   * @returns al estudiante, los datos públicos de contacto; al admin (y al
   *   superadmin en modo soporte), además los datos oficiales.
   * @throws NotFoundException (404) `NOT_FOUND` si el colegio ya no existe.
   */
  async get(): Promise<SchoolInfo | MySchool> {
    const school = await this.findCurrent();
    const logoUrl = await this.signLogo(school.logoKey);
    const isStudent = RequestContext.get().user?.role === Role.STUDENT;
    return isStudent ? toSchoolInfo(school, logoUrl) : toMySchool(school, logoUrl);
  }

  /**
   * Cambia los datos de contacto. Solo guarda y audita lo que de verdad cambió.
   * @returns los datos del colegio ya actualizados.
   * @throws NotFoundException (404) `NOT_FOUND` si el colegio ya no existe.
   */
  async updateContact(input: UpdateSchoolContactRequest): Promise<MySchool> {
    const { id } = RequestContext.getTenantOrThrow();
    const current = await this.findCurrent();
    const changes = changedTenantFields(current, input);
    const fields = Object.keys(changes);
    if (fields.length > 0) {
      await this.repository.update(id, changes);
      await this.audit.log({
        action: AuditAction.TENANT_UPDATED,
        entityType: 'tenant',
        entityId: id,
        tenantId: id,
        // Solo los nombres de los campos: los valores son datos de contacto.
        metadata: { fields },
      });
    }
    return toMySchool({ ...current, ...changes }, await this.signLogo(current.logoKey));
  }

  /** El colegio de la membresía, o 404. */
  private async findCurrent(): Promise<MySchoolRow> {
    const { id } = RequestContext.getTenantOrThrow();
    const school = await this.repository.findSchoolInfo(id);
    if (!school) throw tenantNotFound();
    return school;
  }

  /** En la base solo está la clave; al cliente le llega una URL firmada que vence. */
  private async signLogo(key: string | null): Promise<string | null> {
    return key ? this.storage.getSignedUrl(key) : null;
  }
}
