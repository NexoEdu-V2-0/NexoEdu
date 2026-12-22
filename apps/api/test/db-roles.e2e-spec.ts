import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '../src/generated/tenant/client';
import { tenantSql } from '../src/tenant-platform/tenant-sql';
import { createTestApp, closeTestApp, type TestApp } from './helpers/app';
import { cleanUp } from './helpers/db';
import {
  createSchoolWithAdmin,
  createStudent,
  createSuperAdmin,
  loginAs,
  type TestSchool,
} from './helpers/fixtures';

/**
 * Roles de base de datos con mínimo privilegio (HU-73): aplica `roles.sql` con
 * psql y se conecta como `nexoedu_runtime` para comprobar lo que puede y lo que
 * no. Necesita DATABASE_URL y DIRECT_URL, y `psql` instalado (en el CI ya viene
 * con ubuntu-latest).
 *
 * Los roles no se borran al terminar: son globales en la base y las demás
 * corridas los reutilizan.
 */

/** Contraseña fija y solo de prueba: el rol vive en una base desechable. */
const RUNTIME_PASSWORD = 'runtime-e2e-solo-local-1234';
const ROLES_SQL = resolve(__dirname, '../prisma/sql/roles.sql');
/** Código SQLSTATE de "permiso denegado". */
const INSUFFICIENT_PRIVILEGE = '42501';

const directUrl = process.env.DIRECT_URL ?? '';
const databaseUrl = process.env.DATABASE_URL ?? '';

let ctx: TestApp;
let school: TestSchool;
let superAdminId: string;
let runtime: PrismaClient;
let schema: ReturnType<typeof tenantSql>;

/** Corre roles.sql con psql como el rol que migra (el de DIRECT_URL). */
function applyRolesSql(): void {
  const migratorRole = decodeURIComponent(new URL(directUrl).username);
  try {
    execFileSync(
      'psql',
      [
        directUrl,
        '-v',
        'ON_ERROR_STOP=1',
        '-v',
        `runtime_password=${RUNTIME_PASSWORD}`,
        '-v',
        `migrator_role=${migratorRole}`,
        '-f',
        ROLES_SQL,
      ],
      { stdio: 'pipe' },
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(
        'No se encontró `psql`. Instala el cliente de PostgreSQL (postgresql-client) para correr esta prueba; no se omite a propósito.',
      );
    }
    const stderr = (error as { stderr?: Buffer }).stderr?.toString() ?? '';
    // Quita la contraseña de prueba por si psql la repite en el mensaje.
    throw new Error(`roles.sql falló: ${stderr.replaceAll(RUNTIME_PASSWORD, '***')}`);
  }
}

/** DATABASE_URL pero entrando como nexoedu_runtime. */
function runtimeUrl(): string {
  const url = new URL(databaseUrl);
  url.username = 'nexoedu_runtime';
  url.password = RUNTIME_PASSWORD;
  return url.toString();
}

/** Prisma envuelve el error de Postgres; el SQLSTATE viaja en `meta` o en el mensaje. */
function sqlState(error: unknown): string {
  const meta = (error as { meta?: { code?: string; driverAdapterError?: unknown } }).meta;
  if (meta?.code) return meta.code;
  const text = `${(error as Error).message} ${JSON.stringify(meta ?? {})}`;
  return text.includes(INSUFFICIENT_PRIVILEGE) ? INSUFFICIENT_PRIVILEGE : text;
}

/** Espera que la sentencia falle por falta de permisos (42501). */
async function expectDenied(run: () => Promise<unknown>): Promise<void> {
  const error = await run().then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error, 'la sentencia debía fallar').not.toBeNull();
  expect(sqlState(error)).toBe(INSUFFICIENT_PRIVILEGE);
}

beforeAll(async () => {
  // Dos veces a propósito: demuestra que el script es idempotente.
  applyRolesSql();
  applyRolesSql();

  ctx = await createTestApp();
  const superAdmin = await createSuperAdmin(ctx);
  superAdminId = superAdmin.userId;
  // Este colegio nace DESPUÉS de roles.sql: si el runtime puede usarlo es por
  // el paso grantRuntimeAccess del provisioning y los privilegios por defecto.
  school = await createSchoolWithAdmin(ctx, await loginAs(ctx, superAdmin), 'Roles');
  await createStudent(ctx, school);

  schema = tenantSql(school.schemaName);
  runtime = new PrismaClient({
    adapter: new PrismaPg({ connectionString: runtimeUrl(), max: 1 }),
  });
}, 60_000);

afterAll(async () => {
  await runtime?.$disconnect();
  if (ctx) await cleanUp(ctx, school ? [school.id] : [], superAdminId ? [superAdminId] : []);
  await closeTestApp(ctx);
});

describe('rol nexoedu_backup', () => {
  it('puede entrar y leer el schema de un colegio creado después de roles.sql', async () => {
    const rows = await ctx.db.$queryRaw<{ usage: boolean; read: boolean }[]>`
      SELECT has_schema_privilege('nexoedu_backup', ${school.schemaName}, 'USAGE') AS usage,
             has_table_privilege('nexoedu_backup', ${`${school.schemaName}.students`}, 'SELECT') AS read`;
    expect(rows[0]).toEqual({ usage: true, read: true });
  });
});

describe('rol nexoedu_runtime', () => {
  it('lee public y lee y escribe en el schema del colegio', async () => {
    const tenants = await runtime.$queryRaw<{ id: string }[]>`
      SELECT id FROM public.tenants WHERE id = ${school.id}::uuid`;
    expect(tenants).toHaveLength(1);

    const before = await runtime.$queryRaw<{ total: bigint }[]>`
      SELECT count(*) AS total FROM ${schema}.students`;
    expect(Number(before[0]?.total)).toBeGreaterThanOrEqual(1);

    // Un estudiante nuevo directo por el rol runtime (CRUD completo en tablas normales).
    const documentNumber = `RT${randomUUID().replaceAll('-', '').slice(0, 10)}`;
    const neighborhood = await ctx.db.neighborhood.findFirstOrThrow({ where: { isActive: true } });
    await runtime.$executeRaw`
      INSERT INTO ${schema}.students
        (id, user_id, document_type_code, document_number, first_names, last_names, birth_date,
         gender_code, email, locality_id, neighborhood_id, grade_code, updated_at)
      VALUES (${randomUUID()}::uuid, ${randomUUID()}::uuid, 'TI', ${documentNumber}, 'Rol', 'Runtime', '2012-05-10',
              'F', ${`rt-${randomUUID().slice(0, 8)}@example.test`}, ${neighborhood.localityId},
              ${neighborhood.id}, '9', now())`;
    const deleted = await runtime.$executeRaw`
      DELETE FROM ${schema}.students WHERE document_number = ${documentNumber}`;
    expect(deleted).toBe(1);
  });

  it('no puede crear tablas, ni en public ni en un colegio', async () => {
    await expectDenied(() => runtime.$executeRaw`CREATE TABLE public.rol_runtime_x (id int)`);
    await expectDenied(() => runtime.$executeRaw`CREATE TABLE ${schema}.rol_runtime_x (id int)`);
  });

  it('no puede borrar ni alterar el schema de un colegio', async () => {
    await expectDenied(() => runtime.$executeRaw`DROP SCHEMA ${schema} CASCADE`);
    await expectDenied(() => runtime.$executeRaw`ALTER TABLE ${schema}.students ADD COLUMN x int`);
    await expectDenied(() => runtime.$executeRaw`TRUNCATE ${schema}.students`);
  });

  it('en la auditoría solo puede agregar y leer', async () => {
    // Estas filas quedan en la base: la auditoría es de solo-agregar y ni el
    // cleanUp puede borrarla (a propósito, como en las demás suites).
    const entityId = randomUUID();
    await runtime.$executeRaw`
      INSERT INTO public.audit_logs (id, action, entity_type, entity_id)
      VALUES (${randomUUID()}::uuid, 'LOGIN_SUCCESS', 'user', ${entityId}::uuid)`;
    const rows = await runtime.$queryRaw<{ id: string }[]>`
      SELECT id FROM public.audit_logs WHERE entity_id = ${entityId}::uuid`;
    expect(rows).toHaveLength(1);

    await expectDenied(
      () =>
        runtime.$executeRaw`UPDATE public.audit_logs SET action = 'X' WHERE entity_id = ${entityId}::uuid`,
    );
    await expectDenied(
      () => runtime.$executeRaw`DELETE FROM public.audit_logs WHERE entity_id = ${entityId}::uuid`,
    );
    await expectDenied(() => runtime.$executeRaw`TRUNCATE public.audit_logs`);
  });

  it('no puede tocar el historial de migraciones', async () => {
    await expectDenied(() => runtime.$queryRaw`SELECT * FROM public._prisma_migrations`);
    await expectDenied(() => runtime.$queryRaw`SELECT * FROM ${schema}._prisma_migrations`);
  });
});
