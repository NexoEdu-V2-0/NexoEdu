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

describe('IP real detrás de Vercel (PROXY_SHARED_SECRET)', () => {
  const secret = 'clave-ficticia-solo-para-pruebas-0001';
  let ctx: TestApp;

  beforeAll(async () => {
    vi.stubEnv('PROXY_SHARED_SECRET', secret);
    ctx = await createTestApp();
  }, 60_000);

  afterAll(() => closeTestApp(ctx));

  /** Llama a /health como lo haría el proxy y devuelve cuántas peticiones le quedan a esa IP. */
  async function remaining(clientIp: string, sentSecret: string): Promise<number> {
    const response = await ctx
      .api()
      .get('/health')
      .set('x-nexoedu-proxy-secret', sentSecret)
      .set('x-forwarded-for', `${clientIp}, 198.51.100.20`)
      .expect(200);
    return Number(response.headers['x-ratelimit-remaining']);
  }

  it('cuenta el límite por la IP que manda el proxy, y solo si la clave coincide', async () => {
    // Con la clave buena cada IP tiene su propio cupo.
    expect(await remaining('203.0.113.1', secret)).toBe(99);
    expect(await remaining('203.0.113.1', secret)).toBe(98);
    expect(await remaining('203.0.113.2', secret)).toBe(99);

    // Sin ella, inventar otra IP no da un cupo nuevo.
    expect(await remaining('203.0.113.3', 'clave-equivocada')).toBe(99);
    expect(await remaining('203.0.113.4', 'clave-equivocada')).toBe(98);
  });
});
