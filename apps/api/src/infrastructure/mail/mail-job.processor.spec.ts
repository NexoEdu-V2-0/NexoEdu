import { DelayedError } from 'bullmq';
import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MailJobProcessor, type MailJobLike } from './mail-job.processor';

const now = new Date('2027-01-01T15:00:00Z');
const alerts = { recordSecurityEvent: vi.fn().mockResolvedValue(undefined) };

function fakeCounter(start = 0) {
  let value = start;
  return {
    get value() {
      return value;
    },
    incr: vi.fn(() => Promise.resolve(++value)),
    decr: vi.fn(() => Promise.resolve(--value)),
    expire: vi.fn(() => Promise.resolve(1)),
  };
}

function fakeJob(overrides: Partial<MailJobLike> = {}): MailJobLike {
  return {
    data: { to: 'rectora@colegio.edu.co', template: 'ADMIN_INVITATION', data: { a: 'b' } },
    attemptsMade: 1,
    opts: { attempts: 3 },
    moveToDelayed: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('MailJobProcessor.process', () => {
  it('entrega y pone vencimiento al contador del día de Bogotá cuando es el primero', async () => {
    const counter = fakeCounter();
    const deliver = vi.fn().mockResolvedValue(undefined);
    const processor = new MailJobProcessor(
      counter,
      deliver,
      { log: vi.fn() },
      2,
      alerts,
      () => now,
    );

    await processor.process(fakeJob(), 'tok');

    expect(deliver).toHaveBeenCalledOnce();
    expect(counter.incr).toHaveBeenCalledWith('mail:sent:2027-01-01');
    expect(counter.expire).toHaveBeenCalledWith('mail:sent:2027-01-01', 172_800);
  });

  it('al pasar el límite devuelve el cupo, reprograma a las 00:05 de Bogotá y lanza DelayedError', async () => {
    const counter = fakeCounter(2);
    const deliver = vi.fn();
    const job = fakeJob();
    const processor = new MailJobProcessor(
      counter,
      deliver,
      { log: vi.fn() },
      2,
      alerts,
      () => now,
    );

    await expect(processor.process(job, 'tok')).rejects.toBeInstanceOf(DelayedError);

    expect(deliver).not.toHaveBeenCalled();
    expect(counter.value).toBe(2);
    expect(job.moveToDelayed).toHaveBeenCalledWith(Date.parse('2027-01-02T05:05:00Z'), 'tok');
  });

  it('si el proveedor falla devuelve el cupo y propaga el error para reintentar', async () => {
    const counter = fakeCounter();
    const processor = new MailJobProcessor(
      counter,
      vi.fn().mockRejectedValue(new Error('caído')),
      { log: vi.fn() },
      10,
      alerts,
      () => now,
    );

    await expect(processor.process(fakeJob())).rejects.toThrow('caído');
    expect(counter.value).toBe(0);
  });
});

describe('MailJobProcessor.handleFailed', () => {
  beforeEach(() => {
    alerts.recordSecurityEvent.mockClear();
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  const build = (log = vi.fn().mockResolvedValue(undefined)) => ({
    log,
    processor: new MailJobProcessor(fakeCounter(), vi.fn(), { log }, 10, alerts),
  });

  it('no audita mientras queden intentos', async () => {
    const { log, processor } = build();
    await processor.handleFailed(fakeJob({ attemptsMade: 2 }));
    expect(log).not.toHaveBeenCalled();
  });

  it('en el último intento audita MAIL_FAILED sin destinatario ni datos', async () => {
    const { log, processor } = build();
    await processor.handleFailed(fakeJob({ attemptsMade: 3 }));
    expect(log).toHaveBeenCalledExactlyOnceWith({
      action: 'MAIL_FAILED',
      entityType: 'mail',
      metadata: { template: 'ADMIN_INVITATION' },
    });
    const logged = String(vi.mocked(Logger.prototype.error).mock.calls[0]?.[0]);
    expect(logged).toContain('r******@c******.edu.co');
    expect(logged).not.toContain('rectora@');
  });

  it('cuenta el fallo como alerta, salvo si el correo fallido era la propia alerta', async () => {
    const { processor } = build();
    await processor.handleFailed(fakeJob({ attemptsMade: 3 }));
    expect(alerts.recordSecurityEvent).toHaveBeenCalledExactlyOnceWith('MAIL_FAILED');

    alerts.recordSecurityEvent.mockClear();
    const alertJob = fakeJob({
      attemptsMade: 3,
      data: { to: 'equipo@nexoedu.co', template: 'SECURITY_ALERT', data: {} },
    });
    await processor.handleFailed(alertJob);
    expect(alerts.recordSecurityEvent).not.toHaveBeenCalled();
  });

  it('un fallo de auditoría no revienta el worker', async () => {
    const { processor } = build(vi.fn().mockRejectedValue(new Error('db caída')));
    await expect(processor.handleFailed(fakeJob({ attemptsMade: 3 }))).resolves.toBeUndefined();
  });

  it('ignora un job indefinido', async () => {
    const { log, processor } = build();
    await processor.handleFailed(undefined);
    expect(log).not.toHaveBeenCalled();
  });
});
