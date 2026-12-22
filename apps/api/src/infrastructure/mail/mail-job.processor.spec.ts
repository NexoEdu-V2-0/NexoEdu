import { DelayedError } from 'bullmq';
import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MailJobProcessor, type MailJobLike } from './mail-job.processor';
import { MailHookRegistry } from './mail-template.hooks';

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

describe('MailJobProcessor con hooks', () => {
  const invitation = () =>
    fakeJob({
      data: { to: 'a@x.test', template: 'STUDENT_INVITATION', data: { userId: 'u1' } },
    });

  function build(deliver = vi.fn().mockResolvedValue(undefined), limit = 10) {
    const hooks = {
      prepare: vi.fn().mockResolvedValue({ activationUrl: 'http://web.test/activate/t' }),
      onSent: vi.fn().mockResolvedValue(undefined),
      onSkipped: vi.fn().mockResolvedValue(undefined),
      onAttemptFailed: vi.fn().mockResolvedValue(undefined),
      onFailed: vi.fn().mockResolvedValue(undefined),
    };
    const registry = new MailHookRegistry();
    registry.register('STUDENT_INVITATION', hooks);
    const counter = fakeCounter();
    const log = vi.fn().mockResolvedValue(undefined);
    const processor = new MailJobProcessor(
      counter,
      deliver,
      { log },
      limit,
      alerts,
      () => now,
      registry,
    );
    return { processor, hooks, counter, deliver, registry, log };
  }

  it('completa los datos al enviar sin guardarlos en el trabajo', async () => {
    const { processor, hooks, deliver } = build();
    const job = invitation();
    await processor.process(job);
    expect(deliver).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { userId: 'u1', activationUrl: 'http://web.test/activate/t' },
      }),
    );
    expect(job.data.data).toEqual({ userId: 'u1' });
    expect(hooks.onSent).toHaveBeenCalledWith({ userId: 'u1' });
  });

  it('si prepare devuelve null lo omite, devuelve el cupo y no falla', async () => {
    const { processor, hooks, deliver, counter } = build();
    hooks.prepare.mockResolvedValue(null);
    await processor.process(invitation());
    expect(deliver).not.toHaveBeenCalled();
    expect(counter.value).toBe(0);
    expect(hooks.onSkipped).toHaveBeenCalledOnce();
    expect(hooks.onSent).not.toHaveBeenCalled();
  });

  it('sin cupo no llama prepare', async () => {
    const { processor, hooks } = build(vi.fn(), 0);
    await expect(processor.process(invitation())).rejects.toBeInstanceOf(DelayedError);
    expect(hooks.prepare).not.toHaveBeenCalled();
  });

  it('un trabajo viejo que ya trae el enlace sale tal cual', async () => {
    const { processor, hooks, deliver } = build();
    const job = invitation();
    job.data.data.activationUrl = 'http://web.test/activate/viejo';
    await processor.process(job);
    expect(hooks.prepare).not.toHaveBeenCalled();
    expect(deliver).toHaveBeenCalledWith(job.data);
  });

  it('avisa cada intento fallido y, solo en el último, el fallo definitivo', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { processor, hooks } = build(vi.fn().mockRejectedValue(new Error('caído')));
    await expect(processor.process(invitation())).rejects.toThrow('caído');
    expect(hooks.onAttemptFailed).toHaveBeenCalledOnce();
    await processor.handleFailed(invitation());
    expect(hooks.onFailed).not.toHaveBeenCalled();
    await processor.handleFailed({ ...invitation(), attemptsMade: 3 });
    expect(hooks.onFailed).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
  });

  it('un aviso que falla no repite el envío, y solo admite un prepare', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { processor, hooks, registry } = build();
    hooks.onSent.mockRejectedValue(new Error('db caída'));
    await expect(processor.process(invitation())).resolves.toBeUndefined();
    expect(() => registry.register('STUDENT_INVITATION', { prepare: vi.fn() })).toThrow();
    vi.restoreAllMocks();
  });
});
