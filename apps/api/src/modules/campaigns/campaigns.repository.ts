import { Injectable } from '@nestjs/common';
import { CampaignStatus, type CampaignListQuery, type PageQuery } from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { CorePrismaService } from '../../core/prisma/core-prisma.service';
import type { Campaign, Prisma as TenantPrisma } from '../../generated/tenant/client';
import type { DistrictCampaign, Prisma as CorePrisma } from '../../generated/core/client';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';

type CapacityCheck = (openCount: number) => void;
type PrepareInstitutionalPatch = (
  row: Campaign | null,
  now: Date,
  count: () => Promise<number>,
) => Promise<TenantPrisma.CampaignUpdateInput>;
type PrepareDistrictPatch = (
  row: DistrictCampaign | null,
  now: Date,
) => CorePrisma.DistrictCampaignUpdateInput;

/** Persistencia de campañas institucionales y distritales en su schema correspondiente. */
@Injectable()
export class CampaignsRepository {
  constructor(
    private readonly tenants: TenantPrismaFactory,
    private readonly core: CorePrismaService,
  ) {}

  /** Obtiene la página actual del colegio o del distrito, según el origen. */
  async list(query: CampaignListQuery, district: boolean) {
    const { page, pageSize, search, sort, category } = query;
    const where = {
      category,
      ...(search ? { title: { contains: search, mode: 'insensitive' as const } } : {}),
    };
    const options = {
      where,
      orderBy: [campaignOrder(sort), { id: 'asc' as const }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    };
    if (district) {
      const model = this.core.districtCampaign;
      return this.core.$transaction([model.findMany(options), model.count({ where })]);
    }
    const db = this.tenants.forCurrentTenant();
    return db.$transaction([db.campaign.findMany(options), db.campaign.count({ where })]);
  }

  /** Busca por UUID en el origen y colegio resueltos por la ruta. */
  find(id: string, district: boolean) {
    return district
      ? this.core.districtCampaign.findUnique({ where: { id } })
      : this.tenants.forCurrentTenant().campaign.findUnique({ where: { id } });
  }

  /**
   * Fechas y título de varias campañas de una vez. Las del colegio solo se
   * buscan si la petición tiene colegio (el superadmin no lo tiene).
   */
  async listByIds(ids: string[], includeInstitutional: boolean) {
    const where = { id: { in: ids } };
    const select = { id: true, title: true, startsAt: true, endsAt: true, status: true };
    const [district, institutional] = await Promise.all([
      this.core.districtCampaign.findMany({ where, select }),
      includeInstitutional
        ? this.tenants.forCurrentTenant().campaign.findMany({ where, select })
        : [],
    ]);
    return { district, institutional };
  }

  /** Busca el correo de inicio de sesión y el nombre del colegio de la inscripción. */
  findConfirmationRecipient(userId: string, tenantId: string) {
    return this.core.tenantMembership.findFirst({
      where: { userId, tenantId, status: 'ACTIVE', role: 'STUDENT', user: { status: 'ACTIVE' } },
      select: { user: { select: { email: true } }, tenant: { select: { name: true } } },
    });
  }

  /** Serializa el conteo y el alta de un mismo colegio. */
  createInstitutional(
    prepare: (now: Date) => TenantPrisma.CampaignCreateInput,
    assertCapacity: CapacityCheck,
  ) {
    return this.withSchoolLock(async (tx, now) => {
      const data = prepare(now);
      assertCapacity(await countOpen(tx, now));
      return tx.campaign.create({ data });
    });
  }

  /** Crea una sola fila para la campaña distrital, en public. */
  createDistrict(data: CorePrisma.DistrictCampaignCreateInput) {
    return this.core.districtCampaign.create({ data });
  }

  /** Lee, verifica y edita dentro del mismo candado que usa el alta. */
  updateInstitutional(id: string, prepare: PrepareInstitutionalPatch) {
    return this.withSchoolLock(async (tx, now) => {
      const before = await tx.campaign.findUnique({ where: { id } });
      const data = await prepare(before, now, () => countOpen(tx, now));
      return tx.campaign.update({ where: { id }, data });
    });
  }

  /** Serializa ediciones distritales de una misma campaña. */
  updateDistrict(id: string, prepare: PrepareDistrictPatch) {
    return this.core.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${'district-campaign:' + id}, 0))`;
      const before = await tx.districtCampaign.findUnique({ where: { id } });
      return tx.districtCampaign.update({ where: { id }, data: prepare(before, new Date()) });
    });
  }

  /**
   * Borra una campaña del colegio con el mismo candado que la edita, para que
   * nadie la publique entre la revisión y el borrado.
   * @param assert Recibe la fila actual y lanza si no se puede borrar.
   */
  deleteInstitutional(id: string, assert: (row: Campaign | null) => void) {
    return this.withSchoolLock(async (tx) => {
      assert(await tx.campaign.findUnique({ where: { id } }));
      return tx.campaign.delete({ where: { id } });
    });
  }

  /** Igual que `deleteInstitutional`, para una campaña distrital. */
  deleteDistrict(id: string, assert: (row: DistrictCampaign | null) => void) {
    return this.core.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${'district-campaign:' + id}, 0))`;
      assert(await tx.districtCampaign.findUnique({ where: { id } }));
      return tx.districtCampaign.delete({ where: { id } });
    });
  }

  /** Guarda la clave de la nueva imagen (o la quita con `null`) y devuelve la campaña. */
  updateImageKey(id: string, imageKey: string | null, district: boolean) {
    return district
      ? this.core.districtCampaign.update({ where: { id }, data: { imageKey } })
      : this.tenants.forCurrentTenant().campaign.update({ where: { id }, data: { imageKey } });
  }

  private withSchoolLock<T>(work: (tx: TenantPrisma.TransactionClient, now: Date) => Promise<T>) {
    const tenantId = RequestContext.getTenantOrThrow().id;
    return this.tenants.forCurrentTenant().$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended('campaign-limit:' || ${tenantId}, 0))`;
      return work(tx, new Date());
    });
  }
}

/** Orden de las listas de campañas; lo comparte la vista de distritales del colegio. */
export function campaignOrder(
  sort: PageQuery['sort'],
): Pick<TenantPrisma.CampaignOrderByWithRelationInput, 'title' | 'startsAt' | 'createdAt'> {
  switch (sort) {
    case 'title':
      return { title: 'asc' };
    case '-title':
      return { title: 'desc' };
    case 'startsAt':
      return { startsAt: 'asc' };
    case '-startsAt':
      return { startsAt: 'desc' };
    case 'createdAt':
      return { createdAt: 'asc' };
    default:
      return { createdAt: 'desc' };
  }
}

function countOpen(tx: TenantPrisma.TransactionClient, now: Date): Promise<number> {
  return tx.campaign.count({
    where: {
      isSystemCampaign: false,
      status: { in: [CampaignStatus.DRAFT, CampaignStatus.ACTIVE] },
      endsAt: { gte: now },
    },
  });
}
