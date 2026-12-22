import { Injectable } from '@nestjs/common';
import { CorePrismaService } from '../core/prisma/core-prisma.service';

/** Consulta en Core el schema de un colegio. */
@Injectable()
export class TenantSchemaRepository {
  constructor(private readonly prisma: CorePrismaService) {}

  /** Devuelve el colegio con su schema, o null si no existe. */
  findById(tenantId: string) {
    return this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { schemaName: true },
    });
  }
}
