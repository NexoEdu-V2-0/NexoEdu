import { Injectable } from '@nestjs/common';
import { CorePrismaService } from '../../core/prisma/core-prisma.service';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';

/** Cuántos ids van en cada consulta a `public.users`. */
const CHUNK_SIZE = 1_000;

/** Lecturas del recordatorio semanal (HU-51). No depende de ninguna petición. */
@Injectable()
export class WeeklyRemindersRepository {
  constructor(
    private readonly core: CorePrismaService,
    private readonly tenants: TenantPrismaFactory,
  ) {}

  /** Campañas institucionales de un colegio que están abiertas en este momento. */
  listOpenInstitutional(schemaName: string, now: Date) {
    return this.tenants.forSchema(schemaName).campaign.findMany({
      where: {
        status: 'ACTIVE',
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gte: now } }],
      },
    });
  }

  /** Campañas distritales abiertas en este momento. */
  listOpenDistrict(now: Date) {
    return this.core.districtCampaign.findMany({
      where: { status: 'ACTIVE', startsAt: { lte: now }, endsAt: { gte: now } },
    });
  }

  /** Estado y última actualización de todos los estudiantes de un colegio. */
  listStudents(schemaName: string) {
    return this.tenants.forSchema(schemaName).student.findMany({
      select: { userId: true, status: true, dataUpdatedAt: true },
    });
  }

  /** Correos de las cuentas ya activadas entre los usuarios pedidos. */
  async listActiveAccounts(userIds: string[]): Promise<{ userId: string; email: string }[]> {
    const accounts: { userId: string; email: string }[] = [];
    for (let offset = 0; offset < userIds.length; offset += CHUNK_SIZE) {
      const rows = await this.core.user.findMany({
        where: { id: { in: userIds.slice(offset, offset + CHUNK_SIZE) }, status: 'ACTIVE' },
        select: { id: true, email: true },
      });
      accounts.push(...rows.map(({ id, email }) => ({ userId: id, email })));
    }
    return accounts;
  }
}
