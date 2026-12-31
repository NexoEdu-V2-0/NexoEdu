import { randomUUID } from 'node:crypto';
import { NotificationType } from '@nexoedu/shared';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';
import { cleanUp } from './helpers/db';
import {
  createSchoolWithAdmin,
  createStudent,
  createSuperAdmin,
  loginAs,
  type TestSchool,
} from './helpers/fixtures';

/** Aviso de campaña nueva (HU-43/HU-50): quién lo recibe y cuándo. */

let ctx: TestApp;
let a: TestSchool;
let b: TestSchool;
let adminA: string;
let sa: string;
let eligibleA: string;
let ineligibleA: string;
let eligibleB: string;
let districtId: string;
const users: string[] = [];
const DAY = 24 * 60 * 60 * 1000;

/** Estudiante con cuenta activa; devuelve su id de usuario. */
async function addStudent(
  school: TestSchool,
  gradeCode: string,
  status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE',
) {
  const email = `aviso-${randomUUID()}@example.test`;
  const user = await ctx.db.user.create({ data: { email, status: 'ACTIVE' } });
  users.push(user.id);
  const id = await createStudent(ctx, school);
  await ctx.tenants
    .forSchema(school.schemaName)
    .student.update({ where: { id }, data: { userId: user.id, gradeCode, status } });
  return user.id;
}

function campaign(title: string, extra: Record<string, unknown> = {}) {
  return {
    title,
    description: 'Actualiza tus datos',
    emailMessage: 'Gracias',
    fieldsToUpdate: ['phone'],
    criteria: { grades: ['11'] },
    // Igual que el formulario cuando se elige "hoy".
    startsAt: new Date(Date.now() + 60_000).toISOString(),
    endsAt: new Date(Date.now() + 30 * DAY).toISOString(),
    status: 'ACTIVE',
    ...extra,
  };
}

const create = (body: object) =>
  ctx.api().post('/campaigns').set('Authorization', adminA).send(body).expect(201);
const edit = (id: string, body: object) =>
  ctx.api().patch(`/campaigns/${id}`).set('Authorization', adminA).send(body).expect(200);

/** Quiénes tienen un aviso de campaña nueva con ese título. */
async function notified(title: string) {
  const rows = await ctx.db.notification.findMany({
    where: { type: NotificationType.CAMPAIGN_NEW, title: `Nueva campaña: ${title}` },
  });
  return rows.map(({ userId }) => userId).sort();
}

beforeAll(async () => {
  ctx = await createTestApp();
  const superAdmin = await createSuperAdmin(ctx);
  users.push(superAdmin.userId);
  sa = await loginAs(ctx, superAdmin);
  [a, b] = await Promise.all([
    createSchoolWithAdmin(ctx, sa, 'Avisos-A'),
    createSchoolWithAdmin(ctx, sa, 'Avisos-B'),
  ]);
  adminA = await loginAs(ctx, a.admin);
  eligibleA = await addStudent(a, '11');
  ineligibleA = await addStudent(a, '10');
  // Mismo grado que pide la campaña, pero inactivo: no debe recibir ningún aviso.
  await addStudent(a, '11', 'INACTIVE');
  eligibleB = await addStudent(b, '11');
}, 120_000);

afterAll(async () => {
  try {
    if (ctx) {
      if (districtId) await ctx.db.districtCampaign.delete({ where: { id: districtId } });
      await ctx.db.notification.deleteMany({ where: { userId: { in: users } } });
      await cleanUp(ctx, [a?.id, b?.id].filter(Boolean), users);
    }
  } finally {
    await closeTestApp(ctx);
  }
}, 60_000);

it('avisa solo a los elegibles del colegio y no repite al editar', async () => {
  const { body } = await create(campaign('Hoy'));
  expect(await notified('Hoy')).toEqual([eligibleA]);

  await edit(body.id, { description: 'Otra descripción' });
  expect(await notified('Hoy')).toEqual([eligibleA]);
  expect(await notified('Hoy')).not.toContain(ineligibleA);
});

it('un borrador avisa al publicarse, no antes', async () => {
  const { body } = await create(campaign('Borrador', { status: 'DRAFT' }));
  expect(await notified('Borrador')).toEqual([]);

  await edit(body.id, { status: 'ACTIVE' });
  expect(await notified('Borrador')).toEqual([eligibleA]);
});

it('no avisa si la campaña empieza otro día', async () => {
  await create(campaign('Futura', { startsAt: new Date(Date.now() + 3 * DAY).toISOString() }));
  expect(await notified('Futura')).toEqual([]);
});

it('una distrital llega solo a los colegios de su alcance', async () => {
  const { body } = await ctx
    .api()
    .post('/district-campaigns')
    .set('Authorization', sa)
    .send(campaign('Distrital', { scope: 'TENANTS', scopeTenantIds: [b.id] }))
    .expect(201);
  districtId = body.id;
  expect(await notified('Distrital')).toEqual([eligibleB]);
});

it('al reabrir una campaña cerrada vuelve a avisar', async () => {
  const { body } = await create(campaign('Reabierta'));
  // No se puede crear una campaña ya cerrada, así que movemos las fechas en la base.
  await ctx.tenants.forSchema(a.schemaName).campaign.update({
    where: { id: body.id },
    data: { startsAt: new Date('2026-01-01Z'), endsAt: new Date('2026-02-01Z') },
  });

  await edit(body.id, { endsAt: new Date(Date.now() + 30 * DAY).toISOString() });
  expect(await notified('Reabierta')).toEqual([eligibleA, eligibleA]);
});

it('guarda el filtro por género y rechaza un código que no existe', async () => {
  const { body } = await create(campaign('Género', { criteria: { genderCodes: ['F'] } }));
  expect(body.criteria.genderCodes).toEqual(['F']);

  const invalid = campaign('Género malo', { criteria: { genderCodes: ['X'] } });
  await ctx.api().post('/campaigns').set('Authorization', adminA).send(invalid).expect(400);
  await ctx
    .api()
    .patch(`/campaigns/${body.id}`)
    .set('Authorization', adminA)
    .send({ criteria: { genderCodes: ['X'] } })
    .expect(400);
});
