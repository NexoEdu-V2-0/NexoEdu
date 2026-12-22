import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { vi } from 'vitest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { loadConfig } from '../../src/config/env';
import { CorePrismaService } from '../../src/core/prisma/core-prisma.service';
import { TenantPrismaFactory } from '../../src/tenant-platform/tenant-prisma.factory';

/** App de prueba con lo que las suites suelen necesitar a la mano. */
export interface TestApp {
  app: NestExpressApplication;
  /** Cliente de `public`, para preparar y revisar datos. */
  db: CorePrismaService;
  /** Clientes por colegio, para meter datos directo en un schema. */
  tenants: TenantPrismaFactory;
  /** Atajo para hacer peticiones HTTP con supertest. */
  api: () => ReturnType<typeof request>;
}

/**
 * Levanta la API completa (AppModule) con las mismas protecciones que en
 * producción: pipe de validación, filtro de errores y todos los guards.
 *
 * Necesita DATABASE_URL y DIRECT_URL. El secreto JWT y la URL del front se
 * fijan aquí para que la suite no dependa del `.env` de cada uno.
 */
export async function createTestApp(): Promise<TestApp> {
  vi.stubEnv('JWT_ACCESS_SECRET', 'e2e-helpers-test-secret-local-only-1234');
  vi.stubEnv('WEB_BASE_URL', 'http://web.test');
  // Sin cron: un cálculo en mitad de una prueba cambiaría las filas que revisa.
  vi.stubEnv('METRICS_CRON', '');
  // Silencia el log de Nest (incluida la "invitación" del correo console).
  vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false });
  configureApp(app, loadConfig());
  await app.init();
  return {
    app,
    db: app.get(CorePrismaService),
    tenants: app.get(TenantPrismaFactory),
    api: () => request(app.getHttpServer()),
  };
}

/** Cierra la app y deshace los cambios de entorno y los espías. */
export async function closeTestApp(ctx: TestApp | undefined): Promise<void> {
  try {
    await ctx?.app.close();
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  }
}
