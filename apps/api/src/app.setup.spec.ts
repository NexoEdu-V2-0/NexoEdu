/**
 * Pruebas de las protecciones globales de la API (HU-12).
 *
 * Levantan una app de Nest en memoria con `configureApp` (la misma función que
 * usa main.ts) y un controlador de prueba, sin base de datos. Así probamos
 * exactamente lo que corre en Render.
 */
import 'reflect-metadata';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  MiddlewareConsumer,
  Module,
  NestModule,
  Post,
} from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { IsString } from 'class-validator';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { configureApp } from './app.setup';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { RequestContextMiddleware } from './common/context/request-context.middleware';
import { LoginThrottle, SensitiveThrottle } from './common/throttle/throttle.decorators';
import { AppThrottleModule } from './common/throttle/throttle.module';
import { loadConfig } from './config/env';
import { AlertService } from './infrastructure/alerts/alert.service';

class EchoDto {
  @IsString()
  name!: string;
}

/** Simula un error de Prisma, que trae nombres internos en el mensaje. */
function prismaError(code: string): Error {
  const error = new Error(
    'Unique constraint failed on the fields: (`document_number`) in students',
  );
  error.name = 'PrismaClientKnownRequestError';
  return Object.assign(error, { code });
}

@Controller()
class TestController {
  @Get('ok')
  ok(): { ok: true } {
    return { ok: true };
  }

  @Post('echo')
  @HttpCode(200)
  echo(@Body() body: EchoDto): EchoDto {
    return body;
  }

  @Get('boom')
  boom(): never {
    throw new Error('fallo en la tabla secret_internal_table');
  }

  @Get('duplicate')
  duplicate(): never {
    throw prismaError('P2002');
  }

  @Get('missing')
  missing(): never {
    throw prismaError('P2025');
  }

  // Ruta falsa a propósito: esta prueba unitaria corre sin base de datos, así que no
  // usa el POST /auth/login real. Aquí solo probamos el decorador @LoginThrottle.
  @Post('login')
  @HttpCode(200)
  @LoginThrottle()
  login(): { ok: true } {
    return { ok: true };
  }

  @Post('sensitive')
  @HttpCode(200)
  @SensitiveThrottle()
  sensitive(): { ok: true } {
    return { ok: true };
  }
}

const recordSecurityEvent = vi.fn().mockResolvedValue(undefined);

@Module({
  imports: [AppThrottleModule],
  controllers: [TestController],
  providers: [
    { provide: AlertService, useValue: { recordSecurityEvent } },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
class TestAppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}

const ALLOWED_ORIGIN = 'https://nexoedu-ashen.vercel.app';
let app: NestExpressApplication;

beforeAll(async () => {
  // Los decoradores de límite leen process.env en cada petición (como en Render).
  vi.stubEnv('THROTTLE_LOGIN_PER_MINUTE', '5');
  vi.stubEnv('THROTTLE_SENSITIVE_PER_MINUTE', '3');
  const moduleRef = await Test.createTestingModule({ imports: [TestAppModule] }).compile();
  app = moduleRef.createNestApplication<NestExpressApplication>();
  const config = loadConfig({
    DATABASE_URL: 'postgresql://localhost/test',
    // Desde HU-10 loadConfig exige el secreto de JWT; aquí basta uno de prueba.
    JWT_ACCESS_SECRET: 'example-for-app-setup-unit-tests-only',
    CORS_ORIGINS: `${ALLOWED_ORIGIN},https://nexoedu-*-nexo-edu.vercel.app`,
  });
  configureApp(app, config);
  await app.init();
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await app.close();
});

describe('helmet y CORS (criterios 1 y 5)', () => {
  it('responde con las cabeceras de seguridad de helmet', async () => {
    const res = await request(app.getHttpServer()).get('/ok');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('permite un origen configurado y deja pasar la cookie', async () => {
    const res = await request(app.getHttpServer()).get('/ok').set('Origin', ALLOWED_ORIGIN);
    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('no permite un proyecto de otro equipo de Vercel', async () => {
    const res = await request(app.getHttpServer())
      .get('/ok')
      .set('Origin', 'https://nexoedu-evil-otro-equipo.vercel.app');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('validación (criterio 3)', () => {
  it('rechaza un campo que el DTO no declara, con detalle por campo', async () => {
    const res = await request(app.getHttpServer())
      .post('/echo')
      .send({ name: 'Ana', role: 'SUPER_ADMIN' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(res.body.correlationId).toEqual(expect.any(String));
    expect(res.body.details).toEqual([{ field: 'role', message: expect.any(String) }]);
  });

  it('acepta el body correcto', async () => {
    const res = await request(app.getHttpServer()).post('/echo').send({ name: 'Ana' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ name: 'Ana' });
  });
});

describe('errores (criterios 4 y 8)', () => {
  it('un error interno sale como 500 genérico, sin stack ni detalles', async () => {
    const res = await request(app.getHttpServer()).get('/boom');
    expect(res.status).toBe(500);
    expect(recordSecurityEvent).toHaveBeenCalledWith('SERVER_ERROR');
    expect(res.body).toEqual({
      statusCode: 500,
      code: 'INTERNAL_ERROR',
      message: expect.any(String),
      correlationId: res.headers['x-correlation-id'],
    });
    expect(JSON.stringify(res.body)).not.toMatch(/secret_internal_table|at |stack/);
  });

  it('Prisma P2002 sale como 409 sin nombres de tablas ni columnas', async () => {
    const res = await request(app.getHttpServer()).get('/duplicate');
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CONFLICT');
    expect(JSON.stringify(res.body)).not.toMatch(/students|document_number/);
  });

  it('Prisma P2025 sale como 404', async () => {
    const res = await request(app.getHttpServer()).get('/missing');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it('una ruta que no existe responde con el mismo formato y en español', async () => {
    const res = await request(app.getHttpServer()).get('/no-existe');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
    expect(res.body.message).not.toMatch(/Cannot GET/);
  });
});

describe('límite de peticiones (criterios 2 y 6)', () => {
  it('el sexto intento de login en un minuto responde 429', async () => {
    const server = app.getHttpServer();
    const body = { email: 'ana@colegio.edu.co', password: 'x' };
    for (let i = 0; i < 5; i++) {
      expect((await request(server).post('/login').send(body)).status).toBe(200);
    }
    const res = await request(server).post('/login').send(body);
    expect(res.status).toBe(429);
    expect(res.body.code).toBe('RATE_LIMITED');
  });

  it('el límite del login es por IP y correo: otro correo de la misma IP sigue entrando', async () => {
    const res = await request(app.getHttpServer())
      .post('/login')
      .send({ email: 'beto@colegio.edu.co', password: 'x' });
    expect(res.status).toBe(200);
  });

  it('@SensitiveThrottle responde 429 al pasar su límite', async () => {
    const server = app.getHttpServer();
    for (let i = 0; i < 3; i++) {
      expect((await request(server).post('/sensitive')).status).toBe(200);
    }
    expect((await request(server).post('/sensitive')).status).toBe(429);
  });
});
