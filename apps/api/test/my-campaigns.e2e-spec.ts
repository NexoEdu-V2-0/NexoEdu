import { randomInt, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PasswordHasher } from '../src/core/auth/password-hasher';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';
import { cleanUp } from './helpers/db';
import {
  createSchoolWithAdmin,
  createSuperAdmin,
  loginAs,
  type TestAccount,
  type TestSchool,
} from './helpers/fixtures';

/**
 * Mis campañas (HU-44) por HTTP con un estudiante real: ver, inscribirse y
 * actualizar datos, incluidos los 404 de campañas que no son para él.
 */

let ctx: TestApp;
let superAdmin: TestAccount;
let schoolA: TestSchool;
let schoolB: TestSchool;
let student: string;
let studentId: string;
let campaignA: string;
let campaignB: string;
let districtB: string;
let graduatesA: string;
let locality: number;
const DAY = 24 * 60 * 60 * 1000;

const dates = () => ({
  startsAt: new Date(Date.now() - DAY),
  endsAt: new Date(Date.now() + 10 * DAY),
});

async function addCampaign(school: TestSchool, title: string, fieldsToUpdate: string[]) {
  const campaign = await ctx.tenants.forSchema(school.schemaName).campaign.create({
    data: {
      title,
      description: 'Campaña de prueba',
      status: 'ACTIVE',
      ...dates(),
      fieldsToUpdate,
      emailMessage: 'Gracias',
      createdByUserId: school.admin.userId,
    },
  });
  return campaign.id;
}

/** Estudiante de grado 11 por graduarse, con cuenta activa y consentimiento dado. */
async function createStudentAccount(school: TestSchool): Promise<string> {
  const password = `Prueba-${randomUUID()}`;
  const email = `mis-campanas-${randomUUID().slice(0, 8)}@example.test`;
  const account = await ctx.db.user.create({
    data: {
      email,
      status: 'ACTIVE',
      passwordHash: await ctx.app.get(PasswordHasher).hash(password),
      memberships: { create: { tenantId: school.id, role: 'STUDENT' } },
    },
  });
  const neighborhood = await ctx.db.neighborhood.findFirstOrThrow({ where: { isActive: true } });
  locality = neighborhood.localityId;
  const created = await ctx.tenants.forSchema(school.schemaName).student.create({
    data: {
      userId: account.id,
      documentTypeCode: 'TI',
      documentNumber: String(randomInt(1_000_000_000, 9_999_999_999)),
      firstNames: 'Estudiante',
      lastNames: 'Mis campañas',
      birthDate: new Date('2009-05-10'),
      genderCode: 'F',
      email,
      localityId: neighborhood.localityId,
      neighborhoodId: neighborhood.id,
      gradeCode: '11',
      readyToGraduate: true,
    },
  });
  studentId = created.id;
  const authorization = await loginAs(ctx, { userId: account.id, email, password });
  // Es menor de edad: el acudiente acepta la política antes de usar la plataforma (HU-31).
  await ctx
    .api()
    .post('/consents')
    .set('Authorization', authorization)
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
  return authorization;
}

beforeAll(async () => {
  ctx = await createTestApp();
  superAdmin = await createSuperAdmin(ctx);
  const sa = await loginAs(ctx, superAdmin);
  [schoolA, schoolB] = await Promise.all([
    createSchoolWithAdmin(ctx, sa, 'A'),
    createSchoolWithAdmin(ctx, sa, 'B'),
  ]);
  student = await createStudentAccount(schoolA);
  campaignA = await addCampaign(schoolA, 'Contacto de A', [
    'phone',
    'address',
    'localityId',
    'neighborhoodId',
  ]);
  campaignB = await addCampaign(schoolB, 'Solo para B', ['phone']);
  const district = await ctx.db.districtCampaign.create({
    data: {
      title: 'Distrital solo B',
      description: 'Fuera del alcance de A',
      status: 'ACTIVE',
      ...dates(),
      scope: 'TENANTS',
      scopeTenantIds: [schoolB.id],
      fieldsToUpdate: ['phone'],
      emailMessage: 'Gracias',
      createdByUserId: superAdmin.userId,
    },
  });
  districtB = district.id;
  const graduates = await ctx.tenants
    .forSchema(schoolA.schemaName)
    .campaign.findFirstOrThrow({ where: { systemKey: 'GRADUATES' } });
  graduatesA = graduates.id;
}, 120_000);

afterAll(async () => {
  try {
    if (ctx) {
      if (districtB) await ctx.db.districtCampaign.delete({ where: { id: districtB } });
      await cleanUp(
        ctx,
        [schoolA?.id, schoolB?.id].filter(Boolean),
        [superAdmin?.userId].filter(Boolean),
      );
    }
  } finally {
    await closeTestApp(ctx);
  }
}, 60_000);

const api = () => ctx.api();
const enrollUrl = (origin: string, id: string) => `/me/campaigns/${origin}/${id}/enroll`;
const dataUrl = (origin: string, id: string) => `/me/campaigns/${origin}/${id}/data`;
const enrollments = () =>
  ctx.tenants.forSchema(schoolA.schemaName).campaignEnrollment.findMany({ where: { studentId } });
const history = () =>
  ctx.tenants.forSchema(schoolA.schemaName).dataChangeHistory.findMany({ where: { studentId } });

describe('Mis campañas', () => {
  it('lista Graduados primero y la campaña del colegio, nada de otro colegio', async () => {
    const { body } = await api().get('/me/campaigns').set('Authorization', student).expect(200);
    expect(body.map((c: { title: string }) => c.title)).toEqual(['Graduados', 'Contacto de A']);
    expect(body[0]).toMatchObject({
      origin: 'INSTITUTIONAL',
      isSystemCampaign: true,
      endsAt: null,
      enrollmentStatus: null,
      imageUrl: null,
      fieldsToUpdate: ['email', 'phone', 'address', 'localityId', 'neighborhoodId'],
    });
  });

  it('inscribirse dos veces deja una sola inscripción', async () => {
    for (let i = 0; i < 2; i++) {
      const { body } = await api()
        .post(enrollUrl('INSTITUTIONAL', campaignA))
        .set('Authorization', student)
        .expect(200);
      expect(body).toMatchObject({ id: campaignA, enrollmentStatus: 'ENROLLED' });
    }
    expect(await enrollments()).toHaveLength(1);
  });

  it('una campaña de otro colegio o una distrital fuera del alcance responde 404', async () => {
    await api()
      .post(enrollUrl('INSTITUTIONAL', campaignB))
      .set('Authorization', student)
      .expect(404);
    await api().post(enrollUrl('DISTRICT', districtB)).set('Authorization', student).expect(404);
    await api()
      .put(dataUrl('INSTITUTIONAL', campaignB))
      .set('Authorization', student)
      .send({ phone: '3001234567' })
      .expect(404);
    // Con el origen cambiado tampoco aparece: la institucional no es distrital.
    await api().post(enrollUrl('DISTRICT', campaignA)).set('Authorization', student).expect(404);
    await api().post(enrollUrl('OTRO', campaignA)).set('Authorization', student).expect(400);
  });

  it('rechaza un dato que la campaña no pide y los que nunca se cambian', async () => {
    const response = await api()
      .put(dataUrl('INSTITUTIONAL', campaignA))
      .set('Authorization', student)
      .send({ phone: '3001234567', email: 'otro@example.test' })
      .expect(400);
    expect(response.body.details).toEqual([
      { field: 'email', message: 'Esta campaña no pide actualizar este dato.' },
    ]);
    await api()
      .put(dataUrl('INSTITUTIONAL', campaignA))
      .set('Authorization', student)
      .send({ documentNumber: '999' })
      .expect(400);
    const neighborhood = await ctx.db.neighborhood.findFirstOrThrow({
      where: { localityId: { not: locality }, isActive: true },
    });
    await api()
      .put(dataUrl('INSTITUTIONAL', campaignA))
      .set('Authorization', student)
      .send({ neighborhoodId: neighborhood.id })
      .expect(400);
    expect(await history()).toEqual([]);
  });

  it('actualiza solo lo que pide, deja historial y marca la inscripción', async () => {
    const { body } = await api()
      .put(dataUrl('INSTITUTIONAL', campaignA))
      .set('Authorization', student)
      .send({ phone: ' 300 123 4567 ', address: 'Calle 1 # 2-3' })
      .expect(200);
    expect(body).toMatchObject({ id: campaignA, enrollmentStatus: 'UPDATED' });
    const saved = await ctx.tenants
      .forSchema(schoolA.schemaName)
      .student.findUniqueOrThrow({ where: { id: studentId } });
    expect(saved).toMatchObject({ phone: '300 123 4567', address: 'Calle 1 # 2-3' });
    expect(saved.dataUpdatedAt).not.toBeNull();
    const rows = await history();
    expect(rows.map((r) => [r.field, r.source]).sort()).toEqual([
      ['address', 'STUDENT_CAMPAIGN'],
      ['phone', 'STUDENT_CAMPAIGN'],
    ]);
    expect(await enrollments()).toMatchObject([{ status: 'UPDATED' }]);
  });

  it('confirmar sin cambios en Graduados también cuenta como actualizar', async () => {
    const students = ctx.tenants.forSchema(schoolA.schemaName).student;
    const old = new Date('2025-01-01T12:00:00Z');
    await students.update({ where: { id: studentId }, data: { dataUpdatedAt: old } });
    const before = (await history()).length;

    const { body } = await api()
      .put(dataUrl('INSTITUTIONAL', graduatesA))
      .set('Authorization', student)
      .send({})
      .expect(200);

    expect(body).toMatchObject({ isSystemCampaign: true, enrollmentStatus: 'UPDATED' });
    const saved = await students.findUniqueOrThrow({ where: { id: studentId } });
    expect(saved.dataUpdatedAt!.getTime()).toBeGreaterThan(old.getTime());
    expect(await history()).toHaveLength(before);
    const { body: profile } = await api().get('/me/student').set('Authorization', student);
    expect(profile.freshness).toBe('GREEN');
  });

  it('es solo para estudiantes', async () => {
    const admin = await loginAs(ctx, schoolA.admin);
    await api().get('/me/campaigns').set('Authorization', admin).expect(403);
  });
});
