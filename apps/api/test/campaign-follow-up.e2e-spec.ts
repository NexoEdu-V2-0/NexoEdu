import { randomInt, randomUUID } from 'node:crypto';
import { CampaignOrigin, EnrollmentStatus } from '@nexoedu/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
 * Seguimiento de campañas (HU-47) por HTTP: conteos, filtro por estado,
 * paginación entre colegios en una distrital y CSV.
 */

let ctx: TestApp;
let superAdmin: TestAccount;
let sa: string;
let schoolA: TestSchool;
let schoolB: TestSchool;
let adminA: string;
let campaignA: string;
let districtId: string;
const DAY = 24 * 60 * 60 * 1000;

async function addStudent(school: TestSchool, lastNames: string, gradeCode = '11') {
  const neighborhood = await ctx.db.neighborhood.findFirstOrThrow({ where: { isActive: true } });
  const student = await ctx.tenants.forSchema(school.schemaName).student.create({
    data: {
      userId: randomUUID(),
      documentTypeCode: 'TI',
      documentNumber: String(randomInt(1_000_000_000, 9_999_999_999)),
      firstNames: 'Estudiante',
      lastNames,
      birthDate: new Date('2009-05-10'),
      genderCode: 'F',
      email: `seg-${randomUUID().slice(0, 8)}@example.test`,
      localityId: neighborhood.localityId,
      neighborhoodId: neighborhood.id,
      gradeCode,
      groupName: '01',
    },
    select: { id: true },
  });
  return student.id;
}

async function enroll(
  school: TestSchool,
  studentId: string,
  origin: CampaignOrigin,
  campaignId: string,
  status: EnrollmentStatus,
) {
  await ctx.tenants.forSchema(school.schemaName).campaignEnrollment.create({
    data: { studentId, campaignOrigin: origin, campaignId, status },
  });
}

const dates = () => ({
  startsAt: new Date(Date.now() - DAY),
  endsAt: new Date(Date.now() + 10 * DAY),
});

beforeAll(async () => {
  ctx = await createTestApp();
  superAdmin = await createSuperAdmin(ctx);
  sa = await loginAs(ctx, superAdmin);
  [schoolA, schoolB] = await Promise.all([
    createSchoolWithAdmin(ctx, sa, 'A'),
    createSchoolWithAdmin(ctx, sa, 'B'),
  ]);
  adminA = await loginAs(ctx, schoolA.admin);

  const updated = await addStudent(schoolA, 'Alfa');
  const enrolled = await addStudent(schoolA, 'Beta');
  await addStudent(schoolA, 'Gamma');
  await addStudent(schoolA, 'Delta', '9');
  const updatedB = await addStudent(schoolB, 'Epsilon');
  await addStudent(schoolB, 'Zeta');

  const created = await ctx.tenants.forSchema(schoolA.schemaName).campaign.create({
    data: {
      title: 'Once de A',
      description: 'Seguimiento',
      status: 'ACTIVE',
      ...dates(),
      criteriaGrades: ['11'],
      fieldsToUpdate: ['phone'],
      emailMessage: 'Gracias',
      createdByUserId: schoolA.admin.userId,
    },
  });
  campaignA = created.id;
  await enroll(schoolA, updated, 'INSTITUTIONAL', campaignA, 'UPDATED');
  await enroll(schoolA, enrolled, 'INSTITUTIONAL', campaignA, 'ENROLLED');

  const district = await ctx.db.districtCampaign.create({
    data: {
      title: 'Once de A y B',
      description: 'Seguimiento distrital',
      status: 'ACTIVE',
      ...dates(),
      scope: 'TENANTS',
      scopeTenantIds: [schoolA.id, schoolB.id],
      criteriaGrades: ['11'],
      fieldsToUpdate: ['phone'],
      emailMessage: 'Gracias',
      createdByUserId: superAdmin.userId,
    },
  });
  districtId = district.id;
  await enroll(schoolA, updated, 'DISTRICT', districtId, 'UPDATED');
  await enroll(schoolB, updatedB, 'DISTRICT', districtId, 'UPDATED');
}, 120_000);

afterAll(async () => {
  try {
    if (ctx) {
      if (districtId) await ctx.db.districtCampaign.delete({ where: { id: districtId } });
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

const lastNames = (body: { students: { items: { lastNames: string }[] } }) =>
  body.students.items.map((s) => s.lastNames);

describe('Seguimiento de una campaña institucional', () => {
  const url = () => `/campaigns/INSTITUTIONAL/${campaignA}/follow-up`;

  it('cuenta sobre los elegibles: 3 de grado 11, 1 actualizó y 1 está inscrito', async () => {
    const { body } = await ctx.api().get(url()).set('Authorization', adminA).expect(200);
    expect(body).toMatchObject({
      eligible: 3,
      enrolled: 1,
      updated: 1,
      missing: 2,
      percentUpdated: 33.3,
      students: { total: 3, page: 1, pageSize: 20 },
    });
    expect(lastNames(body)).toEqual(['Alfa', 'Beta', 'Gamma']);
    expect(body.students.items[0]).toMatchObject({
      schoolName: null,
      gradeCode: '11',
      groupName: '01',
      enrollmentStatus: 'UPDATED',
    });
    expect(body.students.items[2]).toMatchObject({ enrollmentStatus: null, enrolledAt: null });
  });

  it.each([
    ['missing', ['Beta', 'Gamma']],
    ['enrolled', ['Beta']],
    ['updated', ['Alfa']],
  ])('state=%s filtra la tabla sin cambiar los conteos', async (state, expected) => {
    const { body } = await ctx
      .api()
      .get(url())
      .query({ state })
      .set('Authorization', adminA)
      .expect(200);
    expect(lastNames(body)).toEqual(expected);
    expect(body.students.total).toBe(expected.length);
    expect(body.eligible).toBe(3);
  });

  it('busca por apellido y rechaza un estado que no existe', async () => {
    const { body } = await ctx
      .api()
      .get(url())
      .query({ search: 'gam' })
      .set('Authorization', adminA)
      .expect(200);
    expect(lastNames(body)).toEqual(['Gamma']);
    await ctx.api().get(url()).query({ state: 'otro' }).set('Authorization', adminA).expect(400);
  });

  it('Graduados también tiene seguimiento (lo usa Daniel con state=missing)', async () => {
    const graduates = await ctx.tenants
      .forSchema(schoolA.schemaName)
      .campaign.findFirstOrThrow({ where: { systemKey: 'GRADUATES' } });
    const { body } = await ctx
      .api()
      .get(`/campaigns/INSTITUTIONAL/${graduates.id}/follow-up`)
      .query({ state: 'missing' })
      .set('Authorization', adminA)
      .expect(200);
    // Nadie está marcado "por graduarse" en esta suite.
    expect(body).toMatchObject({ eligible: 0, percentUpdated: 0, students: { total: 0 } });
  });

  it('descarga el CSV con BOM, el nombre del colegio y el filtro aplicado', async () => {
    const response = await ctx
      .api()
      .get(`${url()}.csv`)
      .query({ state: 'missing' })
      .set('Authorization', adminA)
      .buffer(true)
      .parse((res, done) => {
        let data = '';
        res.on('data', (chunk: Buffer) => (data += chunk.toString('utf8')));
        res.on('end', () => done(null, data));
      })
      .expect(200);
    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.headers['content-disposition']).toContain('seguimiento-');
    const lines = (response.body as string).replace('\uFEFF', '').trim().split('\r\n');
    expect(lines[0]).toBe(
      'colegio,apellidos,nombres,grado,grupo,estado,inscripcion,ultima_actualizacion',
    );
    expect(lines.slice(1).map((line) => line.split(',').slice(0, 2))).toEqual([
      [schoolA.name, 'Beta'],
      [schoolA.name, 'Gamma'],
    ]);
    expect(lines[1]).toContain('Inscrito sin actualizar');
  });

  it('la ruta distrital no es para el admin de un colegio (403)', async () => {
    await ctx
      .api()
      .get(`/campaigns/DISTRICT/${districtId}/follow-up`)
      .set('Authorization', adminA)
      .expect(403);
  });
});

describe('Seguimiento de una campaña distrital', () => {
  const url = () => `/campaigns/DISTRICT/${districtId}/follow-up`;

  it('suma los colegios del alcance y marca el colegio de cada fila', async () => {
    const { body } = await ctx.api().get(url()).set('Authorization', sa).expect(200);
    expect(body).toMatchObject({
      eligible: 5,
      enrolled: 0,
      updated: 2,
      missing: 3,
      percentUpdated: 40,
      students: { total: 5 },
    });
    expect(body.students.items.map((s: { schoolName: string }) => s.schoolName)).toEqual([
      schoolA.name,
      schoolA.name,
      schoolA.name,
      schoolB.name,
      schoolB.name,
    ]);
  });

  it('una página puede tomar el final de un colegio y el comienzo del siguiente', async () => {
    const { body } = await ctx
      .api()
      .get(url())
      .query({ page: 2, pageSize: 2 })
      .set('Authorization', sa)
      .expect(200);
    expect(lastNames(body)).toEqual(['Gamma', 'Epsilon']);
  });

  it('una distrital que no existe responde 404', async () => {
    await ctx
      .api()
      .get(`/campaigns/DISTRICT/${randomUUID()}/follow-up`)
      .set('Authorization', sa)
      .expect(404);
  });

  it('el superadmin no entra a la ruta institucional sin colegio (403)', async () => {
    await ctx
      .api()
      .get(`/campaigns/INSTITUTIONAL/${campaignA}/follow-up`)
      .set('Authorization', sa)
      .expect(403);
  });
});
