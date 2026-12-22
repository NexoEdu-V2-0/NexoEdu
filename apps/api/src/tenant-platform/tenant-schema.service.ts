import { Injectable } from '@nestjs/common';
import { assertTenantSchemaName } from './migrations/tenant-migration.rules';
import { TenantSchemaRepository } from './tenant-schema.repository';

/**
 * Schema de un colegio a partir de su id, para los trabajos en segundo plano
 * que no tienen petición (en un endpoint el colegio sale de la membresía).
 */
@Injectable()
export class TenantSchemaService {
  constructor(private readonly repository: TenantSchemaRepository) {}

  /**
   * @param tenantId id que puso la propia API en el trabajo, nunca el cliente.
   * @returns el schema, o null si el colegio no existe.
   * @throws Error si el nombre guardado no cumple `^tenant_[0-9a-f]{12}$`.
   */
  async findSchemaName(tenantId: string): Promise<string | null> {
    const tenant = await this.repository.findById(tenantId);
    if (!tenant) return null;
    assertTenantSchemaName(tenant.schemaName);
    return tenant.schemaName;
  }
}
