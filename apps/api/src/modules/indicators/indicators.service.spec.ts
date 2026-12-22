import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runWithRequestContext } from '../../common/context/request-context';
import type { AuditService } from '../../core/audit/audit.service';
import type { CampaignsService } from '../campaigns/campaigns.service';
import type { IndicatorsRepository } from './indicators.repository';
import { IndicatorsService } from './indicators.service';
import type { MetricsRunner } from './metrics-runner.service';

const repository = {
  findSchoolHistory: vi.fn(),
  findSchoolCut: vi.fn(),
  findDistrictHistory: vi.fn(),
  findDistrictCut: vi.fn(),
  findNeighborhoodIds: vi.fn(),
  findSchoolComparison: vi.fn(),
  findSchoolCampaignRows: vi.fn(),
};
const campaigns = { findSummaries: vi.fn() };
const runner = { isRunning: vi.fn(), runForDate: vi.fn() };
const audit = { log: vi.fn() };

let service: IndicatorsService;

beforeEach(() => {
  vi.resetAllMocks();
  repository.findSchoolHistory.mockResolvedValue([]);
  campaigns.findSummaries.mockResolvedValue([]);
  service = new IndicatorsService(
    repository as unknown as IndicatorsRepository,
    campaigns as unknown as CampaignsService,
    runner as unknown as MetricsRunner,
    audit as unknown as AuditService,
  );
});

describe('IndicatorsService', () => {
  it('lee solo el colegio de la sesión y sin cortes responde `lastMetricDate: null`', async () => {
    const context = {
      correlationId: 'test',
      ip: '127.0.0.1',
      tenant: { id: 'school-a', schemaName: 'tenant_000000000001', accessMode: 'NORMAL' as const },
    };
    const result = await runWithRequestContext(context, () =>
      service.school({ from: '2026-12-01', to: '2026-12-22' }),
    );
    expect(repository.findSchoolHistory).toHaveBeenCalledWith(
      'school-a',
      '2026-12-01',
      '2026-12-22',
    );
    expect(repository.findSchoolCut).not.toHaveBeenCalled();
    expect(result).toMatchObject({ lastMetricDate: null, campaigns: [] });
  });

  it('responde 404 si la campaña distrital no existe', async () => {
    await expect(service.district({ campaignId: 'no-existe' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(repository.findDistrictHistory).not.toHaveBeenCalled();
  });

  it('no arranca otro cálculo si ya hay uno', async () => {
    runner.isRunning.mockReturnValue(true);
    await expect(service.recalculate()).rejects.toBeInstanceOf(ConflictException);
    expect(runner.runForDate).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('responde sin esperar el cálculo y si falla solo lo anota', async () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    runner.runForDate.mockRejectedValue(new Error('sin base'));
    const { metricDate } = await service.recalculate();
    expect(runner.runForDate).toHaveBeenCalledWith(metricDate, 'all');
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'METRICS_RECALCULATED', metadata: { metricDate } }),
    );
    await vi.waitFor(() => expect(error).toHaveBeenCalled());
  });
});
