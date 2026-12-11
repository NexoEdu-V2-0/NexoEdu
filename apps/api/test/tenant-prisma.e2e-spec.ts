/**
 * HU-19: TenantPrismaFactory contra un Postgres de verdad. Crea dos colegios
 * de prueba con su migración, escribe un estudiante en cada uno y comprueba
 * que cada cliente solo ve el suyo, incluso con consultas en paralelo.
 */
import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '../src/generated/core/client';
import { loadMigrationConfig } from '../src/config/env';
import { runWithRequestContext } from '../src/common/context/request-context';
import { withSchema } from '../src/tenant-platform/migrations/tenant-migration.rules';
import { runPrismaDeploy } from '../src/tenant-platform/migrations/tenant-migrator';
import { TenantPrismaFactory } from '../src/tenant-platform/tenant-prisma.factory';
import { tenantSql } from '../src/tenant-platform/tenant-sql';

const { directUrl } = loadMigrationConfig();
const schemaA = `tenant_${randomBytes(6).toString('hex')}`;
const schemaB = `tenant_${randomBytes(6).toString('hex')}`;
const core = new PrismaClient({ adapter: new PrismaPg({ connectionString: directUrl, max: 1 }) });
// Igual que en la API: los clientes de colegio usan DATABASE_URL (en CI y en local es la misma base).
const factory = new TenantPrismaFactory({
  databaseUrl: process.env.DATABASE_URL ?? directUrl,
  poolMax: 2,
  clientCacheSize: 20,
});

/** Datos mínimos de un estudiante ficticio. */
const student = (documentNumber: string) => ({
  userId: randomUUID(),
  documentTypeCode: 'TI',
  documentNumber,
  firstNames: 'Prueba',
  lastNames: 'Ficticia',
  birthDate: new Date('2010-01-01'),
  genderCode: 'F',
  email: `${documentNumber}@example.test`,
  localityId: 1,
  neighborhoodId: 1,
  gradeCode: '10',
});

beforeAll(async () => {
  for (const schema of [schemaA, schemaB]) {
    await runPrismaDeploy(withSchema(directUrl, schema));
  }
  await factory.forSchema(schemaA).student.create({ data: student(`A${schemaA.slice(-8)}`) });
  await factory.forSchema(schemaB).student.create({ data: student(`B${schemaB.slice(-8)}`) });
}, 60_000);

afterAll(async () => {
  try {
    await factory.onModuleDestroy();
    for (const schema of [schemaA, schemaB]) {
      await core.$executeRaw`DROP SCHEMA IF EXISTS ${tenantSql(schema)} CASCADE`;
    }
  } finally {
    await core.$disconnect();
  }
});

describe('TenantPrismaFactory (HU-19)', () => {
  it('cada cliente solo ve los estudiantes de su colegio', async () => {
    const [inA, inB] = await Promise.all([
      factory.forSchema(schemaA).student.findMany(),
      factory.forSchema(schemaB).student.findMany(),
    ]);
    expect(inA.map((s) => s.documentNumber)).toEqual([`A${schemaA.slice(-8)}`]);
    expect(inB.map((s) => s.documentNumber)).toEqual([`B${schemaB.slice(-8)}`]);
  });

  it('peticiones intercaladas de dos colegios no se mezclan', async () => {
    const tenant = (schemaName: string) => ({
      correlationId: randomUUID(),
      ip: '127.0.0.1',
      tenant: { id: schemaName, schemaName, accessMode: 'NORMAL' as const },
    });
    // 40 "peticiones" en paralelo, alternando colegio: cada una debe leer solo el suyo.
    const results = await Promise.all(
      Array.from({ length: 40 }, (_, i) => {
        const schema = i % 2 === 0 ? schemaA : schemaB;
        return runWithRequestContext(tenant(schema), async () => {
          const rows = await factory.forCurrentTenant().student.findMany();
          return { schema, first: rows.map((s) => s.documentNumber[0]) };
        });
      }),
    );
    for (const { schema, first } of results) {
      expect(first).toEqual([schema === schemaA ? 'A' : 'B']);
    }
  });

  it('tenantSql sirve para consultar un colegio con SQL crudo', async () => {
    const rows = await core.$queryRaw<{ total: bigint }[]>`
      SELECT count(*) AS total FROM ${tenantSql(schemaA)}.students`;
    expect(Number(rows[0].total)).toBe(1);
  });
});
