import { Injectable } from '@nestjs/common';
import { CampaignScope, CampaignStatus, type CampaignListQuery } from '@nexoedu/shared';
import { CorePrismaService } from '../../core/prisma/core-prisma.service';
import type { Prisma } from '../../generated/core/client';
import { campaignOrder } from './campaigns.repository';

/** Lo que hace falta saber de un colegio para ver si una distrital lo alcanza. */
export interface SchoolPlace {
  tenantId: string;
  localityId: number;
}

/** Lecturas de las campañas distritales que alcanzan a un colegio (HU-98). */
@Injectable()
export class SchoolDistrictCampaignsRepository {
  constructor(private readonly core: CorePrismaService) {}

  /** Localidad del colegio, que sale de su barrio (no hay `tenants.locality_id`). */
  async findSchoolPlace(tenantId: string): Promise<SchoolPlace> {
    const tenant = await this.core.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { neighborhood: { select: { localityId: true } } },
    });
    return { tenantId, localityId: tenant.neighborhood.localityId };
  }

  /** Página de distritales visibles para el colegio y su total. */
  list(school: SchoolPlace, { page, pageSize, search, sort, category }: CampaignListQuery) {
    const where: Prisma.DistrictCampaignWhereInput = {
      ...visibleTo(school),
      category,
      ...(search ? { title: { contains: search, mode: 'insensitive' } } : {}),
    };
    return this.core.$transaction([
      this.core.districtCampaign.findMany({
        where,
        orderBy: [campaignOrder(sort), { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.core.districtCampaign.count({ where }),
    ]);
  }

  /** La campaña, o `null` si no existe, es un borrador o no alcanza al colegio. */
  find(school: SchoolPlace, id: string) {
    return this.core.districtCampaign.findFirst({ where: { id, ...visibleTo(school) } });
  }
}

/** Publicadas (abiertas, programadas o cerradas) cuyo alcance incluye al colegio. */
function visibleTo({ tenantId, localityId }: SchoolPlace): Prisma.DistrictCampaignWhereInput {
  return {
    status: { not: CampaignStatus.DRAFT },
    OR: [
      { scope: CampaignScope.ALL },
      { scope: CampaignScope.LOCALITIES, scopeLocalityIds: { has: localityId } },
      { scope: CampaignScope.TENANTS, scopeTenantIds: { has: tenantId } },
    ],
  };
}
