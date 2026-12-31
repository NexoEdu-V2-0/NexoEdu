import 'reflect-metadata';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SkipThrottle } from '@nestjs/throttler';
import { Role } from '@nexoedu/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { loadConfig } from '../src/config/env';
import { RequestContext } from '../src/common/context/request-context';
import { AllowWithoutConsent } from '../src/common/decorators/allow-without-consent.decorator';
import { Public } from '../src/common/decorators/public.decorator';
import { TenantScoped } from '../src/common/decorators/tenant-scoped.decorator';
import { TokenService } from '../src/core/auth/token.service';
import { CorePrismaService } from '../src/core/prisma/core-prisma.service';
import { TenantContextRepository } from '../src/tenant-platform/tenant-context.repository';

const users: string[] = [];
const schools: string[] = [];
let app: NestExpressApplication;
let db: CorePrismaService;
let tokens: TokenService;

/** Rutas de prueba que exponen el contexto resuelto sin consultar un schema tenant. */
// La prueba de concurrencia hace más de 100 peticiones, el límite global por IP.
@SkipThrottle()
@Controller('test/tenant')
class TenantTestController {
  @Get('public')
  @Public()
  unscoped() {
    return { tenant: RequestContext.get().tenant ?? null };
  }

  @Get()
  // Esta ruta prueba la membresía usando colegios sin schema provisionado.
  @AllowWithoutConsent()
  @TenantScoped()
  scoped() {
    return RequestContext.getTenantOrThrow();
  }
}

// Se monta sobre AppModule para probar la cadena real: JwtAuthGuard → RolesGuard → TenantGuard.
@Module({ imports: [AppModule], controllers: [TenantTestController] })
class TenantTestModule {}

/** Firma un access token real con los claims indicados y devuelve la cabecera Authorization. */
function identity(userId: string, role: Role, tenantId: string | null): string {
  const user = { id: userId, email: '', role, tenantId, tenantName: null, mustConsent: false };
  return `Bearer ${tokens.signAccessToken(user, randomUUID())}`;
}

async function schoolMember(status: 'ACTIVE' | 'DISABLED' = 'ACTIVE') {
  const suffix = randomBytes(6).toString('hex');
  const neighborhood = await db.neighborhood.findFirstOrThrow({ select: { id: true } });
  const tenant = await db.tenant.create({
    data: {
      name: 'Colegio de prueba',
      daneCode: String(randomInt(1_000_000_000_000)).padStart(12, '0'),
      slug: suffix,
      schemaName: `tenant_${suffix}`,
      neighborhoodId: neighborhood.id,
      status: 'ACTIVE',
    },
  });
  schools.push(tenant.id);
  const user = await db.user.create({
    data: { email: `student-${suffix}@example.test`, status: 'ACTIVE' },
  });
  users.push(user.id);
  await db.tenantMembership.create({
    data: { userId: user.id, tenantId: tenant.id, role: 'STUDENT', status },
  });
  return { userId: user.id, tenant, authorization: identity(user.id, Role.STUDENT, tenant.id) };
}

const api = () => request(app.getHttpServer());
const scoped = (authorization: string) =>
  api().get('/test/tenant').set({ Authorization: authorization });

beforeAll(async () => {
  vi.stubEnv('JWT_ACCESS_SECRET', 'tenant-context-test-secret-local-only');
  app = await NestFactory.create<NestExpressApplication>(TenantTestModule, { logger: false });
  // Mismas protecciones que en producción: pipe de validación y filtro de errores globales.
  configureApp(app, loadConfig());
  await app.init();
  db = app.get(CorePrismaService);
  tokens = app.get(TokenService);
});

afterAll(async () => {
  try {
    if (db) {
      await db.tenantMembership.deleteMany({ where: { userId: { in: users } } });
      await db.user.deleteMany({ where: { id: { in: users } } });
      await db.tenant.deleteMany({ where: { id: { in: schools } } });
    }
  } finally {
    await app?.close();
    vi.unstubAllEnvs();
  }
});

describe('Contexto de colegio', () => {
  it('aísla el schema en 100 peticiones intercaladas e ignora el colegio enviado por el cliente', async () => {
    const a = await schoolMember();
    const b = await schoolMember();
    const requests = Array.from({ length: 100 }, (_, index) => (index % 2 === 0 ? [a, b] : [b, a]));
    await Promise.all(
      requests.map(async ([own, other]) => {
        const response = await scoped(own.authorization)
          .set('X-Tenant-Id', other.tenant.id)
          .query({ tenantId: other.tenant.id })
          .expect(200);
        expect(response.body).toEqual({
          id: own.tenant.id,
          schemaName: own.tenant.schemaName,
          accessMode: 'NORMAL',
        });
      }),
    );
  });

  it('deja pasar rutas sin alcance de colegio y exige sesión en las acotadas', async () => {
    await api().get('/test/tenant/public').expect(200, { tenant: null });
    await api().get('/test/tenant').expect(401);
  });

  it('deniega membresías deshabilitadas, colegios inactivos y superadmins', async () => {
    const disabled = await schoolMember('DISABLED');
    const inactive = await schoolMember();
    await db.tenant.update({ where: { id: inactive.tenant.id }, data: { status: 'INACTIVE' } });
    await scoped(disabled.authorization).expect(403);
    await scoped(inactive.authorization).expect(403);
    const superAdmin = await scoped(identity(randomUUID(), Role.SUPER_ADMIN, null)).expect(403);
    // Al superadmin se le niega, pero no es un cruce de colegios: no se audita.
    expect(
      await db.auditLog.count({
        where: {
          action: 'CROSS_TENANT_DENIED',
          correlationId: superAdmin.headers['x-correlation-id'],
        },
      }),
    ).toBe(0);
  });

  it('deniega una sesión cuyo colegio o rol ya no coincide con la membresía', async () => {
    const member = await schoolMember();
    await scoped(identity(member.userId, Role.STUDENT, randomUUID())).expect(403);
    await scoped(identity(member.userId, Role.INSTITUTION_ADMIN, member.tenant.id)).expect(403);
  });

  it('responde 403 ante un fallo de Core y audita la denegación por correlationId', async () => {
    const member = await schoolMember();
    const repository = app.get(TenantContextRepository);
    const lookup = vi
      .spyOn(repository, 'findActiveMembership')
      .mockRejectedValueOnce(new Error('Fallo interno de Core'));
    try {
      const response = await scoped(member.authorization).expect(403);
      const correlationId = response.headers['x-correlation-id'];
      expect(response.body).toEqual({
        code: 'FORBIDDEN',
        statusCode: 403,
        message: 'No tienes acceso a la institución de esta operación.',
        correlationId,
      });
      await expect(
        db.auditLog.findFirstOrThrow({
          where: { action: 'CROSS_TENANT_DENIED', correlationId, actorUserId: member.userId },
        }),
      ).resolves.toMatchObject({ actorRole: Role.STUDENT, metadata: null });
    } finally {
      lookup.mockRestore();
    }
  });

  it('vuelve a consultar la membresía una vez vencen los 30 segundos de caché', async () => {
    const member = await schoolMember();
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      await scoped(member.authorization).expect(200);
      await db.tenantMembership.updateMany({
        where: { userId: member.userId },
        data: { status: 'DISABLED' },
      });
      clock.mockReturnValue(now + 29_999);
      await scoped(member.authorization).expect(200);
      clock.mockReturnValue(now + 30_000);
      await scoped(member.authorization).expect(403);
    } finally {
      clock.mockRestore();
    }
  });
});
