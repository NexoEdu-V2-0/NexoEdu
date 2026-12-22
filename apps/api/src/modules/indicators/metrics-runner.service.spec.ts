import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import type { EligibilityService } from '../campaigns/eligibility.service';
import { MetricsRunInProgressError, MetricsRunner } from './metrics-runner.service';
import type { MetricsRepository, MetricsSchool } from './metrics.repository';

const DATE = '2026-12-22';

const school = (id: string, lastMetricDate: string | null = null): MetricsSchool => ({
  id,
  name: `Colegio ${id}`,
  schemaName: `tenant_00000000000${id}`,
  localityId: 1,
  lastMetricDate,
});

const repository = {
  listActiveSchools: vi.fn(),
  listDistrictCampaigns: vi.fn(),
  findLastCutBefore: vi.fn(),
  replaceSchoolMetrics: vi.fn(),
  replaceDistrictMetrics: vi.fn(),
};

/** Cliente de colegio vacío; el colegio 2 falla al consultar. */
const tenants = {
  forSchema: (schema: string) => ({
    $queryRaw: () =>
      schema.endsWith('2') ? Promise.reject(new Error('sin schema')) : Promise.resolve([]),
    campaign: { findMany: () => Promise.resolve([]) },
  }),
};

let runner: MetricsRunner;

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  repository.listActiveSchools.mockResolvedValue([school('1'), school('2'), school('3', DATE)]);
  repository.listDistrictCampaigns.mockResolvedValue([]);
  repository.findLastCutBefore.mockResolvedValue(null);
  runner = new MetricsRunner(
    repository as unknown as MetricsRepository,
    tenants as unknown as TenantPrismaFactory,
    {} as EligibilityService,
  );
});

describe('MetricsRunner', () => {
  it('si un colegio falla siguen los demás y su marca no se mueve', async () => {
    const report = await runner.runForDate(DATE, 'all');

    expect(report.schools.map((s) => [s.tenantId, s.ok])).toEqual([
      ['1', true],
      ['2', false],
      ['3', true],
    ]);
    expect(report.schools[1]?.error).toBe('Error');
    // La marca se guarda junto con las filas: solo para los que salieron bien.
    expect(repository.replaceSchoolMetrics.mock.calls.map((call) => call[0])).toEqual(['1', '3']);
    expect(repository.replaceDistrictMetrics).toHaveBeenCalledWith(DATE);
    expect(report.districtOk).toBe(true);
  });

  it('en modo `missing` salta los que ya tienen el día, pero recalcula el distrito', async () => {
    repository.listActiveSchools.mockResolvedValue([school('3', DATE)]);
    const report = await runner.runForDate(DATE, 'missing');
    expect(report.schools).toEqual([]);
    expect(repository.replaceDistrictMetrics).toHaveBeenCalledOnce();
  });

  it('avisa en el log qué colegios quedan fuera del distrito', async () => {
    await runner.runForDate(DATE, 'all');
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      `El distrito del ${DATE} se calcula sin estos colegios: Colegio 2 (2)`,
    );
  });

  it('no lo avisa si el colegio que falló conserva sus filas del día', async () => {
    repository.listActiveSchools.mockResolvedValue([school('2', DATE)]);
    await runner.runForDate(DATE, 'all');
    expect(Logger.prototype.warn).not.toHaveBeenCalled();
  });

  it('avisa en el reporte si falla el distrito', async () => {
    repository.replaceDistrictMetrics.mockRejectedValue(new Error('x'));
    expect((await runner.runForDate(DATE, 'all')).districtOk).toBe(false);
  });

  it('no deja correr dos a la vez y libera el candado al terminar', async () => {
    const first = runner.runForDate(DATE, 'all');
    await expect(runner.runForDate(DATE, 'all')).rejects.toBeInstanceOf(MetricsRunInProgressError);
    await first;
    await expect(runner.runForDate(DATE, 'all')).resolves.toBeDefined();
  });

  it('libera el candado aunque falle la lista de colegios', async () => {
    repository.listActiveSchools.mockRejectedValueOnce(new Error('sin base'));
    await expect(runner.runForDate(DATE, 'all')).rejects.toThrow('sin base');
    await expect(runner.runForDate(DATE, 'all')).resolves.toBeDefined();
  });
});
