import { Injectable } from '@nestjs/common';
import { CampaignOrigin } from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { CorePrismaService } from '../../core/prisma/core-prisma.service';
import { Prisma } from '../../generated/tenant/client';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import { tenantSql } from '../../tenant-platform/tenant-sql';
import type { CampaignRef } from './follow-up.repository';

interface ReminderReservation {
  previousAt: Date | null;
  reservedAt: Date | null;
}

/** Guarda el control de 24 horas en la fila de la campaña de su propio schema. */
@Injectable()
export class CampaignRemindersRepository {
  constructor(
    private readonly core: CorePrismaService,
    private readonly tenants: TenantPrismaFactory,
  ) {}

  /** Reserva el envío y devuelve ambas fechas en una sola sentencia SQL. */
  async reserve({ origin, id }: CampaignRef): Promise<ReminderReservation | undefined> {
    const { db, table } = this.location(origin);
    // El candado permite recuperar la fecha anterior dentro del mismo UPDATE.
    // Ante dos clics, PostgreSQL vuelve a evaluar el límite tras esperar el candado.
    // Las fechas salen en UTC para que el adaptador no dependa de la zona de la conexión.
    const [reservation] = await db.$queryRaw<ReminderReservation[]>`
      WITH previous AS MATERIALIZED (
        SELECT last_reminder_at FROM ${table} WHERE id = ${id}::uuid FOR UPDATE
      ), reserved AS (
        UPDATE ${table} AS campaign
        SET last_reminder_at = now()
        FROM previous
        WHERE campaign.id = ${id}::uuid
          AND (previous.last_reminder_at IS NULL
            OR previous.last_reminder_at < now() - interval '24 hours')
        RETURNING campaign.last_reminder_at
      )
      SELECT previous.last_reminder_at AT TIME ZONE 'UTC' AS "previousAt",
             reserved.last_reminder_at AT TIME ZONE 'UTC' AS "reservedAt"
      FROM previous LEFT JOIN reserved ON true
    `;
    return reservation;
  }

  /** Restaura el valor que tenía la campaña si todavía pertenece a este envío. */
  async restore({ origin, id }: CampaignRef, reservedAt: Date, previousAt: Date | null) {
    const { db, table } = this.location(origin);
    await db.$executeRaw`
      UPDATE ${table} SET last_reminder_at = ${previousAt?.toISOString() ?? null}::timestamptz
      WHERE id = ${id}::uuid AND last_reminder_at = ${reservedAt.toISOString()}::timestamptz
    `;
  }

  private location(origin: CampaignOrigin) {
    return origin === CampaignOrigin.INSTITUTIONAL
      ? {
          db: this.tenants.forCurrentTenant(),
          table: Prisma.sql`${tenantSql(RequestContext.getTenantOrThrow().schemaName)}.campaigns`,
        }
      : { db: this.core, table: Prisma.sql`public.district_campaigns` };
  }
}
