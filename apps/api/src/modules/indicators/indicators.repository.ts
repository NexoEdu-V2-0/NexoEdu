import { Injectable } from '@nestjs/common';
import { MetricKey } from '@nexoedu/shared';
import { CorePrismaService } from '../../core/prisma/core-prisma.service';
import type { ComparedSchool, MetricPoint, SchoolMetricPoint } from './indicators.rules';

/** Las columnas `date` se guardan como medianoche UTC. */
const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

interface StoredRow {
  metricDate: Date;
  metricKey: string;
  category: string;
  dimensionKey: string;
  dimensionValue: string;
  value: { toNumber(): number };
}

const toPoint = (row: StoredRow): MetricPoint => ({
  date: toDay(row.metricDate),
  metricKey: row.metricKey,
  category: row.category,
  dimensionKey: row.dimensionKey,
  dimensionValue: row.dimensionValue,
  value: row.value.toNumber(),
});

/** Lecturas de los tableros: solo tablas de métricas y catálogos de `public`. */
@Injectable()
export class IndicatorsRepository {
  constructor(private readonly core: CorePrismaService) {}

  /**
   * Filas totales y de campañas de un colegio en el rango, para las series.
   * @param tenantId Colegio.
   * @param from Primer día, incluido.
   * @param to Último día, incluido.
   */
  async findSchoolHistory(tenantId: string, from: string, to: string): Promise<MetricPoint[]> {
    const rows = await this.core.schoolMetricDaily.findMany({
      where: {
        tenantId,
        metricDate: { gte: toDate(from), lte: toDate(to) },
        dimensionKey: { in: ['all', 'campaign'] },
      },
    });
    return rows.map(toPoint);
  }

  /** Todas las filas de un colegio en un día. */
  async findSchoolCut(tenantId: string, date: string): Promise<MetricPoint[]> {
    const rows = await this.core.schoolMetricDaily.findMany({
      where: { tenantId, metricDate: toDate(date) },
    });
    return rows.map(toPoint);
  }

  /**
   * Filas totales y de campañas del distrito en el rango.
   * @param from Primer día, incluido.
   * @param to Último día, incluido.
   * @param localityId Si viene, trae además las filas de esa localidad.
   */
  async findDistrictHistory(from: string, to: string, localityId?: number): Promise<MetricPoint[]> {
    const rows = await this.core.districtMetricDaily.findMany({
      where: {
        metricDate: { gte: toDate(from), lte: toDate(to) },
        OR: [
          { dimensionKey: { in: ['all', 'campaign'] } },
          ...(localityId ? [{ dimensionKey: 'locality', dimensionValue: String(localityId) }] : []),
        ],
      },
    });
    return rows.map(toPoint);
  }

  /** Todas las filas del distrito en un día. */
  async findDistrictCut(date: string): Promise<MetricPoint[]> {
    const rows = await this.core.districtMetricDaily.findMany({
      where: { metricDate: toDate(date) },
    });
    return rows.map(toPoint);
  }

  /** Ids (como texto, igual que en las métricas) de los barrios de una localidad. */
  async findNeighborhoodIds(localityId: number): Promise<string[]> {
    const rows = await this.core.neighborhood.findMany({
      where: { localityId },
      select: { id: true },
    });
    return rows.map((row) => String(row.id));
  }

  /**
   * Colegios con datos en el rango, con las filas totales de su último corte.
   * @param from Primer día, incluido.
   * @param to Último día, incluido.
   * @param localityId Localidad del colegio (la de su barrio).
   * @returns los colegios por nombre y sus filas.
   */
  async findSchoolComparison(
    from: string,
    to: string,
    localityId?: number,
  ): Promise<{ schools: ComparedSchool[]; totals: SchoolMetricPoint[] }> {
    const cuts = await this.core.schoolMetricDaily.groupBy({
      by: ['tenantId'],
      where: {
        metricDate: { gte: toDate(from), lte: toDate(to) },
        ...(localityId ? { tenant: { neighborhood: { localityId } } } : {}),
      },
      _max: { metricDate: true },
    });
    if (cuts.length === 0) return { schools: [], totals: [] };

    const lastCut = new Map(cuts.map((cut) => [cut.tenantId, cut._max.metricDate as Date]));
    const [tenants, rows] = await Promise.all([
      this.core.tenant.findMany({
        where: { id: { in: [...lastCut.keys()] } },
        select: {
          id: true,
          name: true,
          neighborhood: { select: { locality: { select: { id: true, name: true } } } },
        },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
      this.core.schoolMetricDaily.findMany({
        where: {
          dimensionKey: 'all',
          OR: [...lastCut].map(([tenantId, metricDate]) => ({ tenantId, metricDate })),
        },
      }),
    ]);
    return {
      schools: tenants.map((tenant) => ({
        tenantId: tenant.id,
        name: tenant.name,
        locality: tenant.neighborhood.locality,
        lastMetricDate: toDay(lastCut.get(tenant.id) as Date),
      })),
      totals: rows.map((row) => ({ tenantId: row.tenantId, ...toPoint(row) })),
    };
  }

  /** Filas por colegio de una campaña en el rango. */
  async findSchoolCampaignRows(
    campaignId: string,
    from: string,
    to: string,
  ): Promise<SchoolMetricPoint[]> {
    const rows = await this.core.schoolMetricDaily.findMany({
      where: {
        metricKey: MetricKey.CAMPAIGN_PARTICIPATION,
        dimensionValue: campaignId,
        metricDate: { gte: toDate(from), lte: toDate(to) },
      },
    });
    return rows.map((row) => ({ tenantId: row.tenantId, ...toPoint(row) }));
  }
}
