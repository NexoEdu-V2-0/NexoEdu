import { Injectable } from '@nestjs/common';
import { CorePrismaService } from '../../core/prisma/core-prisma.service';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import type { CampaignRef } from './follow-up.repository';

const CHUNK_SIZE = 1_000;

/** A quiénes avisar cuando una campaña cambia de etapa (HU-113). */
@Injectable()
export class CampaignStagesRepository {
  constructor(
    private readonly core: CorePrismaService,
    private readonly tenants: TenantPrismaFactory,
  ) {}

  /**
   * Cuentas de los inscritos de un colegio. No importa si hoy cumplen los
   * criterios: ya se inscribieron. Un retirado (INACTIVE) no cuenta.
   */
  async listEnrolledUserIds(schemaName: string, campaign: CampaignRef): Promise<string[]> {
    const rows = await this.tenants.forSchema(schemaName).student.findMany({
      where: {
        status: { not: 'INACTIVE' },
        campaignEnrollments: {
          some: { campaignOrigin: campaign.origin, campaignId: campaign.id },
        },
      },
      select: { userId: true },
    });
    return rows.map(({ userId }) => userId);
  }

  /** De esas cuentas, las activas con su correo de inicio de sesión. */
  async listActiveAccounts(userIds: string[]): Promise<{ id: string; email: string }[]> {
    const accounts: { id: string; email: string }[] = [];
    for (let offset = 0; offset < userIds.length; offset += CHUNK_SIZE) {
      accounts.push(
        ...(await this.core.user.findMany({
          where: { id: { in: userIds.slice(offset, offset + CHUNK_SIZE) }, status: 'ACTIVE' },
          select: { id: true, email: true },
        })),
      );
    }
    return accounts;
  }

  /** Administradores activos de varios colegios. */
  async listAdminUserIds(tenantIds: string[]): Promise<string[]> {
    const memberships = await this.core.tenantMembership.findMany({
      where: {
        tenantId: { in: tenantIds },
        role: 'INSTITUTION_ADMIN',
        status: 'ACTIVE',
        user: { status: 'ACTIVE' },
      },
      select: { userId: true },
    });
    return memberships.map(({ userId }) => userId);
  }
}
