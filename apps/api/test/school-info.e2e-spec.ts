import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PasswordHasher } from '../src/core/auth/password-hasher';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';
import { cleanUp } from './helpers/db';
import {
  createSchoolWithAdmin,
  createStudent,
  createSuperAdmin,
  loginAs,
  type TestAccount,
  type TestSchool,
} from './helpers/fixtures';

let ctx: TestApp;
let superAdmin: TestAccount;
let superToken: string;
let school: TestSchool;
let admin: string;
let student: string;

beforeAll(async () => {
  ctx = await createTestApp();
  superAdmin = await createSuperAdmin(ctx);
  superToken = await loginAs(ctx, superAdmin);
  school = await createSchoolWithAdmin(ctx, superToken, 'INFO');
  admin = await loginAs(ctx, school.admin);

  const email = `info-${randomUUID()}@example.test`;
  const password = `Prueba-${randomUUID()}`;
  const account = await ctx.db.user.create({
    data: {
      email,
      status: 'ACTIVE',
      passwordHash: await ctx.app.get(PasswordHasher).hash(password),
      memberships: { create: { tenantId: school.id, role: 'STUDENT' } },
    },
  });
  const studentId = await createStudent(ctx, school);
  await ctx.tenants.forSchema(school.schemaName).student.update({
    where: { id: studentId },
    data: { userId: account.id },
  });
  student = await loginAs(ctx, { userId: account.id, email, password });
}, 120_000);

afterAll(async () => {
  try {
    if (ctx) await cleanUp(ctx, [school?.id].filter(Boolean), [superAdmin?.userId]);
  } finally {
    await closeTestApp(ctx);
  }
});

const get = (token: string) => ctx.api().get('/school').set('Authorization', token);

describe('Datos del colegio para el estudiante (HU-89)', () => {
  it('antes de aceptar la política responde 403 CONSENT_REQUIRED', async () => {
    const response = await get(student).expect(403);
    expect(response.body.code).toBe('CONSENT_REQUIRED');
  });

  it('con consentimiento recibe solo los datos públicos de su colegio', async () => {
    await ctx
      .api()
      .post('/consents')
      .set('Authorization', student)
      .send({
        givenBy: 'GUARDIAN',
        guardian: {
          fullName: 'Acudiente de prueba',
          documentTypeCode: 'CC',
          documentNumber: '123FAKE',
          relationship: 'Madre',
        },
      })
      .expect(201);
    const tenant = await ctx.db.tenant.update({
      where: { id: school.id },
      data: { address: 'Calle 1 # 2-3', phone: '3000000000' },
      select: { neighborhood: { select: { id: true, name: true } } },
    });

    const response = await get(student).expect(200);
    expect(response.body).toStrictEqual({
      name: school.name,
      principalName: null,
      address: 'Calle 1 # 2-3',
      neighborhood: tenant.neighborhood,
      phone: '3000000000',
      email: null,
      website: null,
      logoUrl: null,
    });
  });

  it('el superadmin sin modo soporte recibe 403', async () => {
    await get(superToken).expect(403);
  });

  it('sin sesión responde 401', async () => {
    await ctx.api().get('/school').expect(401);
  });
});

const patch = (token: string, body: object) =>
  ctx.api().patch('/school').set('Authorization', token).send(body);

describe('Datos del colegio para el admin (HU-99)', () => {
  it('recibe además los datos oficiales', async () => {
    const response = await get(admin).expect(200);
    expect(response.body).toMatchObject({
      name: school.name,
      status: 'ACTIVE',
      daneCode: expect.any(String),
      createdAt: expect.any(String),
      locality: { id: expect.any(Number), name: expect.any(String) },
    });
  });

  it('cambia solo lo que manda, borra con null y lo deja en la auditoría', async () => {
    const response = await patch(admin, { email: 'CONTACTO@example.test', phone: null }).expect(
      200,
    );
    expect(response.body).toMatchObject({ email: 'contacto@example.test', phone: null });
    expect((await get(admin)).body).toStrictEqual(response.body);

    const log = await ctx.db.auditLog.findFirstOrThrow({
      where: { tenantId: school.id, action: 'TENANT_UPDATED', actorRole: 'INSTITUTION_ADMIN' },
    });
    expect(log.metadata).toStrictEqual({ fields: ['phone', 'email'] });
  });

  it('rechaza datos inválidos y campos que el admin no puede editar', async () => {
    await patch(admin, { website: 'javascript:alert(1)' }).expect(400);
    await patch(admin, { name: 'Otro nombre' }).expect(400);
    await patch(admin, { daneCode: '000000000000' }).expect(400);
  });

  it('guarda el nombre del rector con formato, lo ve el estudiante y se puede borrar', async () => {
    const saved = await patch(admin, { principalName: '  ANA   MARÍA DE LA HOZ ' }).expect(200);
    expect(saved.body.principalName).toBe('Ana María de la Hoz');
    expect((await get(student)).body.principalName).toBe('Ana María de la Hoz');

    await patch(admin, { principalName: 'Ana 123' }).expect(400);
    const cleared = await patch(admin, { principalName: null }).expect(200);
    expect(cleared.body.principalName).toBeNull();
  });

  it('el estudiante y el superadmin no pueden editar', async () => {
    await patch(student, { phone: '3000000000' }).expect(403);
    await patch(superToken, { phone: '3000000000' }).expect(403);
  });
});
