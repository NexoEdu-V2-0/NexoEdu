import { Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueueService } from './queue.service';

vi.mock('ioredis', () => ({ Redis: vi.fn() }));

afterEach(() => {
  vi.resetAllMocks();
  vi.useRealTimers();
});

describe('QueueService', () => {
  it('no crea una conexión sin REDIS_URL', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    expect((await QueueService.connect(undefined)).isEnabled()).toBe(false);
    expect(Redis).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('habilita las colas si Redis responde y cierra la conexión al apagar', async () => {
    const redis = {
      status: 'ready',
      on: vi.fn(),
      connect: vi.fn().mockResolvedValue(undefined),
      ping: vi.fn().mockResolvedValue('PONG'),
      disconnect: vi.fn(),
    };
    vi.mocked(Redis).mockImplementation(function () {
      return redis as unknown as Redis;
    });

    const queues = await QueueService.connect('redis://localhost:6379');

    expect(queues.isEnabled()).toBe(true);
    redis.status = 'reconnecting';
    expect(queues.isEnabled()).toBe(false);
    queues.onApplicationShutdown();
    expect(redis.disconnect).toHaveBeenCalledOnce();
  });

  it('desconecta un Redis que no responde al iniciar y omite la URL del aviso', async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const redis = {
      on: vi.fn(),
      connect: vi.fn(() => new Promise(() => {})),
      disconnect: vi.fn(),
    };
    vi.mocked(Redis).mockImplementation(function () {
      return redis as unknown as Redis;
    });

    const startup = QueueService.connect('rediss://default:example-password@localhost:6379');
    await vi.runAllTimersAsync();

    expect((await startup).isEnabled()).toBe(false);
    expect(redis.disconnect).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'No se pudo conectar a Redis. La API inicia sin colas.',
    );
    warn.mockRestore();
  });
});
