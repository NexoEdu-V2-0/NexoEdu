import 'reflect-metadata';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger as PinoNestLogger } from 'nestjs-pino';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { loadConfig } from '../src/config/env';
import { CorePrismaService } from '../src/core/prisma/core-prisma.service';
import { logOutput } from '../src/infrastructure/observability/observability.module';
import { TenantPrismaFactory } from '../src/tenant-platform/tenant-prisma.factory';
import type { TestApp } from './helpers/app';
import { cleanUp } from './helpers/db';
import {
  createSchoolWithAdmin,
  createSuperAdmin,
  loginAs,
  type TestSchool,
} from './helpers/fixtures';

// Cada línea que la API escribe en el log durante esta suite.
const lines: string[] = [];
let ctx: TestApp;
let school: TestSchool;
let superAdminId: string;

beforeAll(async () => {
  vi.stubEnv('JWT_ACCESS_SECRET', 'e2e-logs-test-secret-local-only-12345678');
  vi.stubEnv('WEB_BASE_URL', 'http://web.test');
  vi.stubEnv('METRICS_CRON', '');
  vi.stubEnv('LOG_LEVEL', 'trace');
  logOutput.destination = { write: (line) => void lines.push(line) };

  // No usamos createTestApp: esa apaga el logger, y aquí se arranca como en main.ts.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  app.useLogger(app.get(PinoNestLogger));
  configureApp(app, loadConfig());
  await app.init();
  ctx = {
    app,
    db: app.get(CorePrismaService),
    tenants: app.get(TenantPrismaFactory),
    api: () => request(app.getHttpServer()),
  };

  const superAdmin = await createSuperAdmin(ctx);
  superAdminId = superAdmin.userId;
  school = await createSchoolWithAdmin(ctx, await loginAs(ctx, superAdmin), 'Logs');
});

afterAll(async () => {
  try {
    await cleanUp(ctx, [school.id], [superAdminId]);
    await ctx.app.close();
  } finally {
    logOutput.destination = undefined;
    Logger.overrideLogger(false);
    vi.unstubAllEnvs();
  }
});

/** Las líneas de una petición: se reconocen por su correlationId. */
async function linesOf(correlationId: string) {
  // "request completed" se escribe cuando la respuesta ya salió: puede llegar un poco después.
  await vi.waitFor(() =>
    expect(lines.some((l) => l.includes(correlationId) && l.includes('request completed'))).toBe(
      true,
    ),
  );
  return lines
    .filter((line) => line.includes(correlationId))
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

describe('Logs (HU-67)', () => {
  it('un login no deja la contraseña, el correo ni los tokens en el log', async () => {
    lines.length = 0;
    const { email, password } = school.admin;
    const response = await ctx.api().post('/auth/login').send({ email, password }).expect(200);

    const correlationId = response.headers['x-correlation-id'];
    const entries = await linesOf(correlationId);
    for (const entry of entries) expect(entry.correlationId).toBe(correlationId);
    expect(entries.at(-1)).toMatchObject({
      userId: school.admin.userId,
      req: { method: 'POST', url: '/auth/login' },
      res: { statusCode: 200 },
    });

    const output = lines.join('');
    expect(output).not.toContain(password);
    expect(output).not.toContain(email);
    expect(output).not.toContain(response.body.accessToken as string);
    expect(output).not.toContain('nx_refresh=');
  });

  it('una búsqueda lleva colegio y usuario, pero no lo que se buscó', async () => {
    const token = await loginAs(ctx, school.admin);
    const documentNumber = String(randomInt(1_000_000_000, 9_999_999_999));
    const correlationId = randomUUID();
    lines.length = 0;

    const response = await ctx
      .api()
      .get(`/students?search=${documentNumber}`)
      .set('Authorization', token)
      .set('x-correlation-id', correlationId)
      .expect(200);

    // El id que manda el cliente se respeta.
    expect(response.headers['x-correlation-id']).toBe(correlationId);
    const completed = (await linesOf(correlationId)).at(-1);
    expect(completed).toMatchObject({
      correlationId,
      tenantId: school.id,
      userId: school.admin.userId,
      req: { method: 'GET', url: '/students' },
    });
    // Una sola vez cada campo: pino no quita llaves repetidas del JSON.
    const raw = lines.find((line) => line.includes('request completed')) ?? '';
    expect(raw.match(/"correlationId"/g)).toHaveLength(1);
    expect(lines.join('')).not.toContain(documentNumber);
    expect(lines.join('')).not.toContain(token.slice('Bearer '.length));
  });

  it('consultar una invitación no deja el token de activación en el log', async () => {
    // Misma forma que un token real; como no existe, la API responde 410.
    const token = randomBytes(32).toString('base64url');
    lines.length = 0;

    const response = await ctx.api().get(`/auth/activation/${token}`).expect(410);

    const completed = (await linesOf(response.headers['x-correlation-id'])).at(-1);
    expect(completed).toMatchObject({
      req: { method: 'GET', url: '/auth/activation/[REDACTED]' },
    });
    expect(lines.join('')).not.toContain(token);
  });

  it('los mensajes de los servicios también salen con el correlationId', async () => {
    const correlationId = randomUUID();
    lines.length = 0;
    // El adaptador de consola escribe su línea con el `Logger` normal de Nest.
    await ctx
      .api()
      .post('/auth/forgot-password')
      .set('x-correlation-id', correlationId)
      .send({ email: school.admin.email })
      .expect(202);

    await vi.waitFor(() => expect(lines.join('')).toContain('PASSWORD_RESET'));
    const mail = lines.find((line) => line.includes('PASSWORD_RESET')) ?? '';
    expect(JSON.parse(mail)).toMatchObject({ context: 'Mail', correlationId });
    expect(lines.join('')).not.toContain(school.admin.email);
  });

  it('no registra las peticiones a /health', async () => {
    lines.length = 0;
    await ctx.api().get('/health').expect(200);
    const response = await ctx.api().get('/catalogs/no-existe');
    await linesOf(response.headers['x-correlation-id']);
    expect(lines.join('')).not.toContain('/health');
  });
});
