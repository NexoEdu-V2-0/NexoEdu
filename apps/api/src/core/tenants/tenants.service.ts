import { Injectable } from '@nestjs/common';
import {
  AuditAction,
  type PageResult,
  type TenantDetail,
  type TenantSummary,
} from '@nexoedu/shared';
import { StorageService } from '../../infrastructure/storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { CatalogService } from '../catalogs/catalog.service';
import { ProvisioningService } from '../../tenant-platform/provisioning/provisioning.service';
import type { CreateTenantDto } from './dto/create-tenant.dto';
import type { ListTenantsQueryDto } from './dto/list-tenants-query.dto';
import type { UpdateTenantDto } from './dto/update-tenant.dto';
import { conflict, tenantNotFound } from './tenants-errors';
import { TenantsRepository } from './tenants.repository';
import {
  buildSlug,
  changedTenantFields,
  decideTenantStatusAction,
  newSchemaName,
  parseTenantSort,
  toTenantDetail,
  toTenantSummary,
  type TenantWithLocality,
} from './tenants.rules';

/**
 * Gestión de colegios por el superadmin: alta (HU-22), consulta (HU-23) y
 * edición o desactivación (HU-25). El alta registra el colegio y su admin en
 * `public` y deja el resto (schema, migraciones, invitación) al provisioning.
 */
@Injectable()
export class TenantsService {
  constructor(
    private readonly repository: TenantsRepository,
    private readonly catalogs: CatalogService,
    private readonly provisioning: ProvisioningService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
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
      throw conflict('Ya hay una institución registrada con ese código DANE.');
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
      principalName: input.principalName,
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
    return this.toSummary(tenant);
  }

  /**
   * Reanuda el provisioning de un colegio en ERROR (o que quedó en
   * PROVISIONING porque la API se reinició a mitad).
   * @throws NotFoundException (404) si el colegio no existe.
   * @throws ConflictException (409) si ya está listo, desactivado o preparándose ahora.
   */
  async retryProvisioning(id: string): Promise<TenantSummary> {
    const current = await this.repository.findSummary(id);
    if (!current) throw tenantNotFound();
    if (this.provisioning.isRunning(id)) {
      throw conflict('La institución se está preparando en este momento. Espera a que termine.');
    }
    const tenant = await this.repository.restartProvisioning(id);
    if (!tenant) throw conflict('Esta institución no tiene nada pendiente por preparar.');

    void this.provisioning.provision(tenant.id);
    return this.toSummary(tenant);
  }

  /**
   * Lista paginada de colegios con búsqueda, filtros y orden (HU-23).
   * @returns la página pedida y el total con esos filtros.
   */
  async list(query: ListTenantsQueryDto): Promise<PageResult<TenantSummary>> {
    const { items, total } = await this.repository.findPage({
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      search: query.search || undefined,
      status: query.status,
      localityId: query.localityId,
      sort: parseTenantSort(query.sort),
    });
    return {
      // Firmar puede tardar (S3), así que se firman todos a la vez.
      items: await Promise.all(items.map((item) => this.toSummary(item))),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /**
   * Detalle de un colegio con sus admins, estudiantes y versión del schema (HU-23).
   * @throws NotFoundException (404) si el colegio no existe.
   */
  async getDetail(id: string): Promise<TenantDetail> {
    const tenant = await this.repository.findDetail(id);
    if (!tenant) throw tenantNotFound();
    // Si no está ACTIVE, el schema puede no existir todavía (o estar a medias),
    // así que ni lo consultamos.
    const studentCount =
      tenant.status === 'ACTIVE' ? await this.repository.countStudents(tenant.schemaName) : 0;
    return toTenantDetail(tenant, studentCount, await this.signLogo(tenant.logoKey));
  }

  /**
   * Edita los datos del colegio. Solo guarda y audita lo que cambió.
   * @returns el detalle ya actualizado.
   * @throws NotFoundException (404) si el colegio no existe.
   * @throws BadRequestException (400) si el barrio nuevo no existe o está inactivo.
   */
  async update(id: string, input: UpdateTenantDto): Promise<TenantDetail> {
    const current = await this.repository.findDetail(id);
    if (!current) throw tenantNotFound();

    const changes = changedTenantFields(current, input);
    const fields = Object.keys(changes);
    if (fields.length > 0) {
      // Solo se valida un barrio nuevo: si el actual se desactivó en el
      // catálogo, igual se tienen que poder editar los demás datos.
      await this.catalogs.assertValid({ neighborhoodId: changes.neighborhoodId });
      await this.repository.update(id, changes);
      await this.audit.log({
        action: AuditAction.TENANT_UPDATED,
        entityType: 'tenant',
        entityId: id,
        tenantId: id,
        // Solo los nombres de los campos: los valores pueden ser datos de contacto.
        metadata: { fields },
      });
    }
    return this.getDetail(id);
  }

  /**
   * Desactiva el colegio: sus usuarios pierden la sesión y no pueden entrar,
   * pero sus datos se conservan. Si ya estaba desactivado no cambia nada.
   * @throws NotFoundException (404) si el colegio no existe.
   * @throws ConflictException (409) si está en PROVISIONING o ERROR.
   */
  deactivate(id: string): Promise<TenantSummary> {
    return this.changeStatus(id, 'INACTIVE');
  }

  /**
   * Vuelve a activar un colegio desactivado. Si ya estaba activo no cambia nada.
   * @throws NotFoundException (404) si el colegio no existe.
   * @throws ConflictException (409) si está en PROVISIONING o ERROR.
   */
  activate(id: string): Promise<TenantSummary> {
    return this.changeStatus(id, 'ACTIVE');
  }

  /** Lo común de activar y desactivar: decidir, cambiar y auditar. */
  private async changeStatus(id: string, requested: 'ACTIVE' | 'INACTIVE'): Promise<TenantSummary> {
    const tenant = await this.repository.findSummary(id);
    if (!tenant) throw tenantNotFound();

    const action = decideTenantStatusAction(tenant.status, requested);
    if (action === 'CONFLICT') {
      throw conflict('Esta institución todavía no está lista; no se puede activar ni desactivar.');
    }
    if (action === 'NONE') return this.toSummary(tenant);

    const deactivating = requested === 'INACTIVE';
    const changed = deactivating
      ? await this.repository.deactivate(id)
      : await this.repository.activate(id);
    // Si otra petición se adelantó, no se audita dos veces el mismo cambio.
    if (changed) {
      await this.audit.log({
        action: deactivating ? AuditAction.TENANT_DEACTIVATED : AuditAction.TENANT_REACTIVATED,
        entityType: 'tenant',
        entityId: id,
        tenantId: id,
      });
    }
    return this.toSummary({ ...tenant, status: requested });
  }

  /** Arma el resumen con el logo ya firmado. */
  private async toSummary(tenant: TenantWithLocality): Promise<TenantSummary> {
    return toTenantSummary(tenant, await this.signLogo(tenant.logoKey));
  }

  /** En la base solo está la clave; al cliente le llega una URL firmada que vence. */
  private async signLogo(key: string | null): Promise<string | null> {
    return key ? this.storage.getSignedUrl(key) : null;
  }
}
