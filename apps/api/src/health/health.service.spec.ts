import { ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { HealthRepository } from './health.repository';
import { HealthService } from './health.service';

describe('HealthService', () => {
  it('solo confirma disponibilidad cuando la consulta termina correctamente', async () => {
    const ping = vi
      .fn()
      .mockRejectedValueOnce(new Error('Sin conexión'))
      .mockResolvedValueOnce(undefined);
    const module = await Test.createTestingModule({
      providers: [HealthService, { provide: HealthRepository, useValue: { ping } }],
    }).compile();
    const health = module.get(HealthService);
    await expect(health.check()).rejects.toThrow(ServiceUnavailableException);
    await expect(health.check()).resolves.toEqual({ status: 'ok', db: 'up' });
    await module.close();
  });
});
