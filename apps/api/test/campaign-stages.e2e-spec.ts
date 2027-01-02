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

/** Etapas de campaña y Mis inscripciones (HU-113), por HTTP con los tres roles. */
let ctx: TestApp;
let superAdmin: TestAccount;
let superToken: string;
let school: TestSchool;
let other: TestSchool;
let admin: string;
let otherAdmin: string;
let student: { token: string; userId: string };

const DAY = 86_400_000;
const at = (days: number) => new Date(Date.now() + days * DAY);
const STAGES = [
  { name: 'Inscripciones' },
  { name: 'Revisión de inscritos', message: 'Pronto te contamos.' },
  { name: 'Cierre' },
];
const payload = (extra: Record<string, unknown> = {}) => ({
  title: 'Etapas e2e',
  description: 'Campaña de prueba.',
  startsAt: at(1).toISOString(),
  endsAt: at(5).toISOString(),
  status: 'ACTIVE',
  fieldsToUpdate: ['phone'],
  emailMessage: 'Gracias.',
  stages: STAGES,
  ...extra,
});

const post = (path: string, token: string, body: object = {}) =>
  ctx.api().post(path).set('Authorization', token).send(body);
const get = (path: string, token: string) => ctx.api().get(path).set('Authorization', token);
const patch = (path: string, token: string, body: object) =>
  ctx.api().patch(path).set('Authorization', token).send(body);

/** Estudiante mayor de edad con cuenta activa y consentimiento dado. */
async function createActiveStudent(target: TestSchool) {
  const password = `Prueba-${randomUUID()}`;
  const email = `etapas-${randomUUID().slice(0, 8)}@example.test`;
  const account = await ctx.db.user.create({
    data: {
      email,
      status: 'ACTIVE',
      passwordHash: await ctx.app.get(PasswordHasher).hash(password),
      memberships: { create: { tenantId: target.id, role: 'STUDENT' } },
    },
  });
  const neighborhood = await ctx.db.neighborhood.findFirstOrThrow({ where: { isActive: true } });
  await ctx.tenants.forSchema(target.schemaName).student.create({
    data: {
      userId: account.id,
      documentTypeCode: 'CC',
      documentNumber: String(randomInt(1_000_000_000, 9_999_999_999)),
      firstNames: 'Estudiante',
      lastNames: 'Etapas',
      birthDate: new Date('2005-05-10'),
      genderCode: 'F',
      email,
      localityId: neighborhood.localityId,
      neighborhoodId: neighborhood.id,
      gradeCode: '11',
    },
  });
  const token = await loginAs(ctx, { userId: account.id, email, password });
  await post('/consents', token, { givenBy: 'STUDENT' }).expect(201);
  return { token, userId: account.id };
}

/** Publica por la API y adelanta el inicio en la base: la API no crea en el pasado. */
async function publish(path: string, token: string, extra: Record<string, unknown> = {}) {
  const created = await post(path, token, payload(extra)).expect(201);
  const data = { startsAt: at(-1) };
  const where = { id: created.body.id as string };
  if (path === '/district-campaigns') await ctx.db.districtCampaign.update({ where, data });
  else await ctx.tenants.forSchema(school.schemaName).campaign.update({ where, data });
  return where.id;
}

const noticesOf = (userId: string, title: string) =>
  ctx.db.notification.findMany({ where: { userId, title: { startsWith: title } } });

beforeAll(async () => {
  ctx = await createTestApp();
  superAdmin = await createSuperAdmin(ctx);
  superToken = await loginAs(ctx, superAdmin);
  school = await createSchoolWithAdmin(ctx, superToken, 'ETA');
  other = await createSchoolWithAdmin(ctx, superToken, 'ETB');
  admin = await loginAs(ctx, school.admin);
  otherAdmin = await loginAs(ctx, other.admin);
  student = await createActiveStudent(school);
}, 120_000);

afterAll(async () => {
  try {
    if (ctx) {
      await cleanUp(ctx, [school?.id, other?.id].filter(Boolean), [superAdmin?.userId]);
      await ctx.db.districtCampaign.deleteMany({ where: { title: 'Etapas e2e' } });
    }
  } finally {
    await closeTestApp(ctx);
  }
});

describe('Etapas de una campaña institucional', () => {
  const body = { fromStage: 0, message: 'Estamos revisando la lista.', sendEmail: true };
  let id: string;

  it('avanza, avisa al inscrito y no avanza dos veces', async () => {
    id = await publish('/campaigns', admin);
    await post(`/me/campaigns/INSTITUTIONAL/${id}/enroll`, student.token).expect(200);

    const moved = await post(`/campaigns/${id}/stages/advance`, admin, body).expect(200);
    expect(moved.body.stages[1]).toMatchObject({
      message: body.message,
      startedAt: expect.any(String),
    });
    const [notice] = await noticesOf(student.userId, 'Revisión de inscritos');
    expect(notice).toMatchObject({
      body: body.message,
      link: `/student/campaigns/enrollments/INSTITUTIONAL/${id}`,
    });

    const repeated = await post(`/campaigns/${id}/stages/advance`, admin, body).expect(409);
    expect(repeated.body.code).toBe('CAMPAIGN_STAGE_CONFLICT');
  });

  it('corrige el mensaje de la etapa, pero no la quita ni la renombra', async () => {
    const message = 'Revisamos la lista hasta el viernes.';
    const stages = [STAGES[0], { ...STAGES[1], message }, STAGES[2]];
    const edited = await patch(`/campaigns/${id}`, admin, { stages }).expect(200);
    expect(edited.body.stages[1]).toMatchObject({ message, startedAt: expect.any(String) });
    await patch(`/campaigns/${id}`, admin, { stages: [STAGES[0], STAGES[2]] }).expect(400);
    await patch(`/campaigns/${id}`, admin, { stages: [] }).expect(400);
  });

  it('sigue en Mis inscripciones cuando la campaña cierra', async () => {
    await patch(`/campaigns/${id}`, admin, { status: 'CLOSED' }).expect(200);
    const open = await get('/me/campaigns', student.token).expect(200);
    expect(open.body.map((card: { id: string }) => card.id)).not.toContain(id);
    const mine = await get('/me/campaigns/enrollments', student.token).expect(200);
    expect(mine.body[0]).toMatchObject({
      id,
      origin: 'INSTITUTIONAL',
      status: 'CLOSED',
      enrollmentStatus: 'ENROLLED',
      canUpdateData: false,
    });
    expect(mine.body[0].stages).toHaveLength(3);
  });

  it('otro colegio, el estudiante y el superadmin no la pueden mover', async () => {
    const path = `/campaigns/${id}/stages/advance`;
    await post(path, otherAdmin, { ...body, fromStage: 1 }).expect(404);
    await post(path, student.token, { ...body, fromStage: 1 }).expect(403);
    await post(path, superToken, { ...body, fromStage: 1 }).expect(403);
  });

  it('rechaza un enlace que no es http(s) y un mensaje vacío', async () => {
    const path = `/campaigns/${id}/stages/advance`;
    await post(path, admin, { ...body, fromStage: 1, link: 'javascript:alert(1)' }).expect(400);
    await post(path, admin, { ...body, fromStage: 1, message: '  ' }).expect(400);
  });
});

describe('Etapas de una campaña distrital', () => {
  it('la mueve la Alcaldía, avisa a la institución con inscritos y ella solo consulta', async () => {
    const id = await publish('/district-campaigns', superToken, { scope: 'ALL' });
    await post(`/me/campaigns/DISTRICT/${id}/enroll`, student.token).expect(200);
    const body = { fromStage: 0, message: 'Cerramos la lista distrital.', sendEmail: false };

    await post(`/district-campaigns/${id}/stages/advance`, admin, body).expect(403);
    await post(`/campaigns/${id}/stages/advance`, admin, body).expect(404);
    await post(`/district-campaigns/${id}/stages/advance`, superToken, body).expect(200);

    const noticed = async (userId: string) =>
      (await ctx.db.notification.findMany({ where: { userId, body: body.message } })).length;
    expect(await noticed(student.userId)).toBe(1);
    expect(await noticed(school.admin.userId)).toBe(1);
    expect(await noticed(other.admin.userId)).toBe(0);

    const seen = await get(`/school/district-campaigns/${id}`, admin).expect(200);
    expect(seen.body.stages[1].message).toBe(body.message);
  });
});
