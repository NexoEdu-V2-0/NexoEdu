import { Injectable } from '@nestjs/common';
import { CorePrismaService } from '../core/prisma/core-prisma.service';

/** Consulta en Core la membresía que sirve para resolver el colegio. */
@Injectable()
export class TenantContextRepository {
  constructor(private readonly prisma: CorePrismaService) {}

  /** Devuelve la única membresía activa del usuario con los datos de su colegio, si existe. */
  findActiveMembership(userId: string) {
    return this.prisma.tenantMembership.findFirst({
      where: { userId, status: 'ACTIVE', user: { status: 'ACTIVE', isSuperAdmin: false } },
      select: { role: true, tenant: { select: { id: true, schemaName: true, status: true } } },
    });
  }
}
