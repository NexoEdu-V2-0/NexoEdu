import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { HealthRepository } from '../src/health/health.repository';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';

describe('GET /health', () => {
  let ctx: TestApp;

  beforeAll(async () => {
    ctx = await createTestApp();
  }, 60_000);

  afterAll(() => closeTestApp(ctx));

  it('responde sin sesión con el contrato exacto cuando PostgreSQL está disponible', async () => {
    await ctx.api().get('/health').expect(200, { status: 'ok', db: 'up' });
  });

  it('responde con el error estándar sin exponer detalles de conexión', async () => {
    const ping = vi.spyOn(ctx.app.get(HealthRepository), 'ping');
    ping.mockRejectedValueOnce(new Error('Fallo simulado de PostgreSQL'));
    try {
      const response = await ctx.api().get('/health').expect(503);
      expect(response.body).toMatchObject({
        statusCode: response.status,
        code: 'INTERNAL_ERROR',
        correlationId: expect.any(String),
        message: expect.any(String),
      });
      expect(response.text).not.toContain('Fallo simulado');
      expect(response.body).not.toHaveProperty('db');
    } finally {
      ping.mockRestore();
    }
  });
});
