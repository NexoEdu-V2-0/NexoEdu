import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  AuditAction,
  ErrorCode,
  type DistrictIndicators,
  type DistrictIndicatorsQuery,
  type IndicatorsQuery,
  type RecalculateIndicatorsResponse,
  type SchoolIndicators,
} from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { AuditService } from '../../core/audit/audit.service';
import { CampaignsService } from '../campaigns/campaigns.service';
import { bogotaToday } from '../campaigns/eligibility.rules';
import { IndicatorsRepository } from './indicators.repository';
import {
  buildBlocks,
  buildCampaigns,
  buildSchoolRows,
  campaignIds,
  cutDates,
  exactCount,
  maskCount,
  resolveRange,
} from './indicators.rules';
import { MetricsRunner } from './metrics-runner.service';
import { describeMetricsError } from './metrics.rules';

/** Tableros del colegio y del distrito, y el recálculo a mano (HU-53). */
@Injectable()
export class IndicatorsService {
  private readonly logger = new Logger(IndicatorsService.name);

  constructor(
    private readonly repository: IndicatorsRepository,
    private readonly campaigns: CampaignsService,
    private readonly runner: MetricsRunner,
    private readonly audit: AuditService,
  ) {}

  /**
   * Tablero del colegio de la sesión, con conteos reales.
   * @param query rango de fechas opcional.
   * @returns los indicadores; sin cortes en el rango, `lastMetricDate` es `null`.
   * @throws BadRequestException (400) si el rango no es válido.
   */
  async school(query: IndicatorsQuery): Promise<SchoolIndicators> {
    const tenantId = RequestContext.getTenantOrThrow().id;
    const now = new Date();
    const { from, to } = resolveRange(query, bogotaToday(now));
    const history = await this.repository.findSchoolHistory(tenantId, from, to);
    const dates = cutDates(history);
    const lastMetricDate = dates.at(-1) ?? null;
    const [cut, summaries] = await Promise.all([
      lastMetricDate ? this.repository.findSchoolCut(tenantId, lastMetricDate) : [],
      this.campaigns.findSummaries(campaignIds(history), true),
    ]);
    const { blocks, graduatesByGroup } = buildBlocks({
      totals: history.filter((row) => row.dimensionKey === 'all'),
      cut,
      dates,
      show: exactCount,
      neighborhoodIds: null,
    });
    return {
      tenantId,
      from,
      to,
      lastMetricDate,
      ...blocks,
      graduates: { ...blocks.graduates, byGroup: graduatesByGroup },
      campaigns: buildCampaigns(history, summaries, now, exactCount),
    };
  }

  /**
   * Tablero del distrito y comparación entre colegios, con los conteos de 1 a 4
   * ocultos.
   * @param query rango, localidad y campaña distrital opcionales.
   * @returns los indicadores del distrito.
   * @throws BadRequestException (400) si el rango no es válido.
   * @throws NotFoundException (404) si `campaignId` no es una campaña distrital.
   */
  async district(query: DistrictIndicatorsQuery): Promise<DistrictIndicators> {
    const now = new Date();
    const { from, to } = resolveRange(query, bogotaToday(now));
    const { localityId, campaignId } = query;
    const chosen = campaignId ? await this.campaigns.findSummaries([campaignId], false) : null;
    if (chosen && chosen.length === 0) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'No encontramos esa campaña distrital.',
      });
    }

    const history = await this.repository.findDistrictHistory(from, to, localityId);
    const dates = cutDates(history);
    const lastMetricDate = dates.at(-1) ?? null;
    const [cut, neighborhoodIds, comparison, campaignRows, summaries] = await Promise.all([
      lastMetricDate ? this.repository.findDistrictCut(lastMetricDate) : [],
      localityId ? this.repository.findNeighborhoodIds(localityId) : null,
      this.repository.findSchoolComparison(from, to, localityId),
      campaignId ? this.repository.findSchoolCampaignRows(campaignId, from, to) : [],
      chosen ?? this.campaigns.findSummaries(campaignIds(history), false),
    ]);
    const { blocks } = buildBlocks({
      // Con localidad, los totales son los de residencia en ella.
      totals: history.filter((row) => row.dimensionKey === (localityId ? 'locality' : 'all')),
      cut,
      dates,
      show: maskCount,
      neighborhoodIds: neighborhoodIds ? new Set(neighborhoodIds) : null,
    });
    return {
      from,
      to,
      localityId: localityId ?? null,
      campaignId: campaignId ?? null,
      lastMetricDate,
      activeSchools: comparison.schools.filter((s) => s.lastMetricDate === lastMetricDate).length,
      ...blocks,
      campaigns: buildCampaigns(history, summaries, now, maskCount),
      schools: buildSchoolRows(comparison.schools, comparison.totals, campaignRows),
    };
  }

  /**
   * Arranca el cálculo de hoy para todos los colegios y responde sin esperarlo.
   * @returns el día que se está calculando.
   * @throws ConflictException (409 `METRICS_RUN_IN_PROGRESS`) si ya hay uno corriendo.
   */
  async recalculate(): Promise<RecalculateIndicatorsResponse> {
    // Entre revisar y arrancar no puede haber ningún await: así no se cuelan dos.
    if (this.runner.isRunning()) {
      throw new ConflictException({
        code: ErrorCode.METRICS_RUN_IN_PROGRESS,
        message: 'Ya hay un cálculo de indicadores en curso. Intenta cuando termine.',
      });
    }
    const metricDate = bogotaToday(new Date());
    void this.runner.runForDate(metricDate, 'all').catch((error: unknown) => {
      this.logger.error(`Falló el recálculo de indicadores: ${describeMetricsError(error)}`);
    });
    await this.audit.log({
      action: AuditAction.METRICS_RECALCULATED,
      entityType: 'metrics',
      metadata: { metricDate },
    });
    return { metricDate };
  }
}
