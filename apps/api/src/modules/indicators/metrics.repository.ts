import { Injectable } from '@nestjs/common';
import { CampaignScope, CampaignStatus, MetricKey } from '@nexoedu/shared';
import { CorePrismaService } from '../../core/prisma/core-prisma.service';
import { Prisma } from '../../generated/core/client';
import type { DistrictCampaignToMeasure } from './metrics/metric-context';
import type { MetricRow } from './metrics.rules';

/** Colegio activo con lo que necesita el cálculo. */
export interface MetricsSchool {
  id: string;
  name: string;
  schemaName: string;
  /** Localidad del colegio (sale de su barrio), para el alcance distrital. */
  localityId: number;
  /** Marca de agua en `YYYY-MM-DD`, o `null` si nunca se calculó. */
  lastMetricDate: string | null;
}

/** Las columnas `date` se guardan como medianoche UTC. */
const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

/** Lecturas y escrituras de las tablas de métricas (`public`). */
@Injectable()
export class MetricsRepository {
  constructor(private readonly core: CorePrismaService) {}

  /**
   * Colegios `ACTIVE` con su marca de agua, por nombre.
   * @returns los colegios que se pueden calcular.
   */
  async listActiveSchools(): Promise<MetricsSchool[]> {
    const tenants = await this.core.tenant.findMany({
      where: { status: 'ACTIVE' },
      select: {
        id: true,
        name: true,
        schemaName: true,
        neighborhood: { select: { localityId: true } },
        metricsWatermark: { select: { lastMetricDate: true } },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return tenants.map(({ neighborhood, metricsWatermark, ...tenant }) => ({
      ...tenant,
      localityId: neighborhood.localityId,
      lastMetricDate: metricsWatermark ? toDay(metricsWatermark.lastMetricDate) : null,
    }));
  }

  /**
   * Distritales que no son borrador y cuyo alcance incluye al colegio. Las
   * fechas se filtran después con `isCampaignMeasured`.
   * @param school Colegio y su localidad.
   * @returns las campañas con sus criterios.
   */
  listDistrictCampaigns(school: MetricsSchool): Promise<DistrictCampaignToMeasure[]> {
    return this.core.districtCampaign.findMany({
      where: {
        status: { not: CampaignStatus.DRAFT },
        OR: [
          { scope: CampaignScope.ALL },
          { scope: CampaignScope.LOCALITIES, scopeLocalityIds: { has: school.localityId } },
          { scope: CampaignScope.TENANTS, scopeTenantIds: { has: school.id } },
        ],
      },
      orderBy: { id: 'asc' },
    });
  }

  /**
   * Último día con filas de un colegio antes de `date`. No sirve la marca de
   * agua: al recalcular el mismo día ya vale `date`.
   * @param tenantId Colegio.
   * @param date Día que se calcula, `YYYY-MM-DD`.
   * @returns la fecha, o `null` si no hay cortes anteriores.
   */
  async findLastCutBefore(tenantId: string, date: string): Promise<string | null> {
    const result = await this.core.schoolMetricDaily.aggregate({
      where: { tenantId, metricDate: { lt: toDate(date) } },
      _max: { metricDate: true },
    });
    return result._max.metricDate ? toDay(result._max.metricDate) : null;
  }

  /**
   * Cambia las filas de un colegio y un día y mueve su marca de agua, todo en
   * una transacción (ADR 0014). Primero se borra: si no, quedarían filas viejas
   * de cortes que ya bajaron a 0.
   * @param tenantId Colegio.
   * @param date Día calculado, `YYYY-MM-DD`.
   * @param rows Filas nuevas, sin llaves repetidas.
   */
  async replaceSchoolMetrics(tenantId: string, date: string, rows: MetricRow[]): Promise<void> {
    const values = rows.map(
      (row) => Prisma.sql`(gen_random_uuid(), ${date}::date, ${tenantId}::uuid, ${row.metricKey},
        ${row.category}, ${row.dimensionKey}, ${row.dimensionValue}, ${row.value}::int)`,
    );
    const watermark = { lastMetricDate: toDate(date), updatedAt: new Date() };
    await this.core.$transaction([
      this.core.schoolMetricDaily.deleteMany({ where: { tenantId, metricDate: toDate(date) } }),
      // Un solo INSERT: son cientos de filas por colegio y una por una sería muy lento.
      ...(values.length === 0
        ? []
        : [
            this.core.$executeRaw`
              INSERT INTO public.school_metrics_daily
                (id, metric_date, tenant_id, metric_key, category,
                 dimension_key, dimension_value, value)
              VALUES ${Prisma.join(values)}
              ON CONFLICT (metric_date, tenant_id, metric_key, category,
                           dimension_key, dimension_value)
              DO UPDATE SET value = EXCLUDED.value
            `,
          ]),
      this.core.schoolMetricsWatermark.upsert({
        where: { tenantId },
        create: { tenantId, ...watermark },
        update: watermark,
      }),
    ]);
  }

  /**
   * Vuelve a armar el distrito de un día como la suma de los colegios. No suben
   * las campañas institucionales (son de cada colegio) ni el corte por grupo de
   * Graduados (los grupos no se comparan entre colegios).
   * @param date Día, `YYYY-MM-DD`.
   */
  async replaceDistrictMetrics(date: string): Promise<void> {
    await this.core.$transaction([
      this.core.districtMetricDaily.deleteMany({ where: { metricDate: toDate(date) } }),
      this.core.$executeRaw`
        INSERT INTO public.district_metrics_daily
          (id, metric_date, metric_key, category, dimension_key, dimension_value, value)
        SELECT gen_random_uuid(), metric_date, metric_key, category,
               dimension_key, dimension_value, SUM(value)
        FROM public.school_metrics_daily
        WHERE metric_date = ${date}::date
          AND (metric_key <> ${MetricKey.CAMPAIGN_PARTICIPATION}
               OR dimension_value IN (SELECT id::text FROM public.district_campaigns))
          AND NOT (metric_key = ${MetricKey.GRADUATES_PROGRESS} AND dimension_key = 'group')
        GROUP BY metric_date, metric_key, category, dimension_key, dimension_value
        ON CONFLICT (metric_date, metric_key, category, dimension_key, dimension_value)
        DO UPDATE SET value = EXCLUDED.value
      `,
    ]);
  }
}
