import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AlertsConfig } from '../../config/env';
import { AlertService } from './alert.service';

const config: AlertsConfig = {
  emailTo: 'equipo@nexoedu.co',
  windowMinutes: 10,
  failedLoginThreshold: 3,
  crossTenantThreshold: 2,
  serverErrorThreshold: 2,
  mailFailedThreshold: 2,
};

const minute = 60_000;

/** Reloj que avanza solo cuando la prueba lo pide. */
function fakeClock(start = '2027-01-01T15:00:00Z') {
  let ms = Date.parse(start);
  return {
    now: () => new Date(ms),
    advance: (minutes: number) => {
      ms += minutes * minute;
    },
  };
}

function buildMemory(
  overrides: Partial<AlertsConfig> = {},
  send = vi.fn().mockResolvedValue(undefined),
) {
  const clock = fakeClock();
  const service = new AlertService(
    { connection: null, isEnabled: () => false },
    () => ({ send }),
    { ...config, ...overrides },
    clock.now,
  );
  return { service, send, clock };
}

describe('AlertService sin Redis', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it('no envía por debajo del umbral', async () => {
    const { service, send } = buildMemory();
    await service.recordSecurityEvent('LOGIN_FAILED');
    await service.recordSecurityEvent('LOGIN_FAILED');
    expect(send).not.toHaveBeenCalled();
  });

  it('envía la alerta con tipo y detalle al pasar el umbral', async () => {
    const { service, send } = buildMemory();
    for (let i = 0; i < 3; i++) await service.recordSecurityEvent('LOGIN_FAILED');

    expect(send).toHaveBeenCalledOnce();
    const message = send.mock.calls[0]?.[0] as {
      to: string;
      template: string;
      data: Record<string, string>;
    };
    expect(message.to).toBe('equipo@nexoedu.co');
    expect(message.template).toBe('SECURITY_ALERT');
    expect(message.data.eventType).toBe('LOGIN_FAILED');
    expect(message.data.detail).toContain('3 inicios de sesión fallidos');
  });

  it('cuenta cada tipo por separado', async () => {
    const { service, send } = buildMemory();
    await service.recordSecurityEvent('LOGIN_FAILED');
    await service.recordSecurityEvent('SERVER_ERROR');
    await service.recordSecurityEvent('CROSS_TENANT_DENIED');
    expect(send).not.toHaveBeenCalled();
  });

  it('no cuenta eventos que ya salieron de la ventana', async () => {
    const { service, send, clock } = buildMemory();
    await service.recordSecurityEvent('SERVER_ERROR');
    clock.advance(11);
    await service.recordSecurityEvent('SERVER_ERROR');
    expect(send).not.toHaveBeenCalled();
  });

  it('no repite dentro de la pausa y vuelve a enviar después de 30 minutos', async () => {
    const { service, send, clock } = buildMemory({ serverErrorThreshold: 1 });
    await service.recordSecurityEvent('SERVER_ERROR');
    clock.advance(29);
    await service.recordSecurityEvent('SERVER_ERROR');
    expect(send).toHaveBeenCalledOnce();

    clock.advance(1);
    await service.recordSecurityEvent('SERVER_ERROR');
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('no lanza si el correo falla y deja el error en el log', async () => {
    const { service } = buildMemory(
      { serverErrorThreshold: 1 },
      vi.fn().mockRejectedValue(new Error('Brevo caído')),
    );
    await expect(service.recordSecurityEvent('SERVER_ERROR')).resolves.toBeUndefined();
    expect(Logger.prototype.error).toHaveBeenCalled();
  });

  it('sin ALERT_EMAIL_TO no cuenta ni envía, y avisa una vez al iniciar', async () => {
    const { service, send } = buildMemory({ emailTo: undefined, failedLoginThreshold: 1 });
    service.onModuleInit();
    await service.recordSecurityEvent('LOGIN_FAILED');
    expect(send).not.toHaveBeenCalled();
    expect(Logger.prototype.warn).toHaveBeenCalledOnce();
  });
});

describe('AlertService con Redis', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  /** Redis falso: el multi devuelve el conteo que le indiquemos y el SET la respuesta de la pausa. */
  function buildRedis(count: number, setReply: 'OK' | null) {
    const chain = {
      zadd: vi.fn().mockReturnThis(),
      zremrangebyscore: vi.fn().mockReturnThis(),
      zcard: vi.fn().mockReturnThis(),
      pexpire: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue([
        [null, 1],
        [null, 0],
        [null, count],
        [null, 1],
      ]),
    };
    const redis = { multi: vi.fn(() => chain), set: vi.fn().mockResolvedValue(setReply) };
    const send = vi.fn().mockResolvedValue(undefined);
    const service = new AlertService(
      { connection: redis as never, isEnabled: () => true },
      () => ({ send }),
      config,
      fakeClock().now,
    );
    return { service, redis, chain, send };
  }

  it('usa el sorted set de la ventana y envía cuando la pausa se toma', async () => {
    const { service, redis, chain, send } = buildRedis(3, 'OK');
    await service.recordSecurityEvent('LOGIN_FAILED');

    expect(chain.zadd).toHaveBeenCalledWith(
      'alerts:events:LOGIN_FAILED',
      expect.any(Number),
      expect.any(String),
    );
    expect(chain.pexpire).toHaveBeenCalledWith('alerts:events:LOGIN_FAILED', 10 * minute);
    expect(redis.set).toHaveBeenCalledWith(
      'alerts:cooldown:LOGIN_FAILED',
      '1',
      'PX',
      30 * minute,
      'NX',
    );
    expect(send).toHaveBeenCalledOnce();
  });

  it('no envía si la pausa ya existía', async () => {
    const { service, send } = buildRedis(5, null);
    await service.recordSecurityEvent('LOGIN_FAILED');
    expect(send).not.toHaveBeenCalled();
  });

  it('no toca la pausa ni envía bajo el umbral', async () => {
    const { service, redis, send } = buildRedis(2, 'OK');
    await service.recordSecurityEvent('LOGIN_FAILED');
    expect(redis.set).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('no lanza si Redis falla', async () => {
    const { service, chain } = buildRedis(3, 'OK');
    chain.exec.mockRejectedValue(new Error('Redis caído'));
    await expect(service.recordSecurityEvent('LOGIN_FAILED')).resolves.toBeUndefined();
    expect(Logger.prototype.error).toHaveBeenCalled();
  });
});
