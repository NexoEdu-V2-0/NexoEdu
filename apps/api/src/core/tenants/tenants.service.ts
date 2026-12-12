import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ErrorCode, type TenantSummary } from '@nexoedu/shared';
import { AuditService } from '../audit/audit.service';
import { CatalogService } from '../catalogs/catalog.service';
import { ProvisioningService } from '../../tenant-platform/provisioning/provisioning.service';
import type { CreateTenantDto } from './dto/create-tenant.dto';
import { TenantsRepository } from './tenants.repository';
import { buildSlug, newSchemaName, toTenantSummary } from './tenants.rules';

/**
 * Alta de colegios por el superadmin (HU-22). Registra el colegio y su admin
 * en `public` y deja el resto (schema, migraciones, invitación) al provisioning.
 */
@Injectable()
export class TenantsService {
  constructor(
    private readonly repository: TenantsRepository,
    private readonly catalogs: CatalogService,
    private readonly provisioning: ProvisioningService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Crea el colegio en PROVISIONING y lanza el provisioning sin esperarlo.
   * @returns el resumen del colegio (el controlador responde 202).
   * @throws BadRequestException (400) si el barrio no existe o está inactivo.
   * @throws ConflictException (409) si el DANE o el correo ya están registrados.
   */
  async create(input: CreateTenantDto): Promise<TenantSummary> {
    await this.catalogs.assertValid({ neighborhoodId: input.neighborhoodId });
    if (await this.repository.daneCodeExists(input.daneCode)) {
      throw conflict('Ya hay un colegio registrado con ese código DANE.');
    }
    // Una cuenta solo puede tener una membresía activa (contratos.md §3.2.1).
    // Para no tener que decidir aquí qué hacer con la membresía que ya tiene,
    // el admin de un colegio nuevo siempre es una cuenta nueva.
    if (await this.repository.emailExists(input.adminEmail)) {
      throw conflict('Ese correo ya tiene una cuenta en NexoEdu. Usa otro para el administrador.');
    }

    const tenant = await this.repository.createWithAdmin({
      name: input.name,
      daneCode: input.daneCode,
      slug: buildSlug(input.name, input.daneCode),
      schemaName: newSchemaName(),
      neighborhoodId: input.neighborhoodId,
      adminEmail: input.adminEmail,
    });
    await this.audit.log({
      action: 'TENANT_CREATED',
      entityType: 'tenant',
      entityId: tenant.id,
      tenantId: tenant.id,
      metadata: { daneCode: tenant.daneCode },
    });

    // Sin await a propósito: crear el schema y migrarlo toma unos segundos, y
    // el front consulta el estado mientras tanto. provision() nunca lanza.
    void this.provisioning.provision(tenant.id);
    return toTenantSummary(tenant);
  }

  /**
   * Reanuda el provisioning de un colegio en ERROR (o que quedó en
   * PROVISIONING porque la API se reinició a mitad).
   * @throws NotFoundException (404) si el colegio no existe.
   * @throws ConflictException (409) si ya está listo, desactivado o preparándose ahora.
   */
  async retryProvisioning(id: string): Promise<TenantSummary> {
    const current = await this.repository.findSummary(id);
    if (!current) {
      throw new NotFoundException({
        statusCode: 404,
        code: ErrorCode.NOT_FOUND,
        message: 'No encontramos ese colegio.',
      });
    }
    if (this.provisioning.isRunning(id)) {
      throw conflict('El colegio se está preparando en este momento. Espera a que termine.');
    }
    const tenant = await this.repository.restartProvisioning(id);
    if (!tenant) throw conflict('Este colegio no tiene nada pendiente por preparar.');

    void this.provisioning.provision(tenant.id);
    return toTenantSummary(tenant);
  }
}

/** 409 con el cuerpo del contrato y un mensaje claro para el superadmin. */
function conflict(message: string): ConflictException {
  return new ConflictException({ statusCode: 409, code: ErrorCode.CONFLICT, message });
}
