import { Logger } from '@nestjs/common';
import type { SchedulerRegistry } from '@nestjs/schedule';
import type { CronJob } from 'cron';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MetricsRunInProgressError, type MetricsRunner } from './metrics-runner.service';
import { MetricsScheduler } from './metrics.scheduler';

const registry = { addCronJob: vi.fn<(name: string, job: CronJob) => void>() };
const runner = { runForDate: vi.fn() };
const scheduler = new MetricsScheduler(
  registry as unknown as SchedulerRegistry,
  runner as unknown as MetricsRunner,
);

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

describe('MetricsScheduler', () => {
  it('con METRICS_CRON vacío no programa nada', () => {
    vi.stubEnv('METRICS_CRON', '');
    scheduler.onApplicationBootstrap();
    expect(registry.addCronJob).not.toHaveBeenCalled();
  });

  it('programa el cron y en cada disparo calcula solo los atrasados', async () => {
    vi.stubEnv('METRICS_CRON', '0 5 * * *');
    scheduler.onApplicationBootstrap();
    const job = registry.addCronJob.mock.calls[0]?.[1];
    await job?.fireOnTick();
    await job?.stop();
    expect(job?.nextDate().toUTC().hour).toBe(5);
    expect(runner.runForDate).toHaveBeenCalledWith(expect.any(String), 'missing');
  });

  it('si ya hay un cálculo en curso lo salta sin lanzar', async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    runner.runForDate.mockRejectedValue(new MetricsRunInProgressError());
    await expect(scheduler.run()).resolves.toBeUndefined();
  });
});
