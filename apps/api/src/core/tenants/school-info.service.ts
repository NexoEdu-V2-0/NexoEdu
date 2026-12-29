import { Injectable } from '@nestjs/common';
import type { SchoolInfo } from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { StorageService } from '../../infrastructure/storage/storage.service';
import { tenantNotFound } from './tenants-errors';
import { TenantsRepository } from './tenants.repository';
import { toSchoolInfo } from './tenants.rules';

/**
 * Datos de contacto del colegio de la sesión (HU-89). El colegio siempre sale de
 * la membresía del usuario, así que nadie puede consultar otro.
 */
@Injectable()
export class SchoolInfoService {
  constructor(
    private readonly repository: TenantsRepository,
    private readonly storage: StorageService,
  ) {}

  /**
   * @returns los datos públicos del colegio, con la URL firmada del logo.
   * @throws NotFoundException (404) `NOT_FOUND` si el colegio ya no existe.
   */
  async get(): Promise<SchoolInfo> {
    const { id } = RequestContext.getTenantOrThrow();
    const school = await this.repository.findSchoolInfo(id);
    if (!school) throw tenantNotFound();
    const logoUrl = school.logoKey ? await this.storage.getSignedUrl(school.logoKey) : null;
    return toSchoolInfo(school, logoUrl);
  }
}
