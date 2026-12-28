import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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

/**
 * Distritales vistas por el admin de un colegio (HU-98): cuáles ve y que nunca
 * se le cuela nada de otro colegio.
 */

let ctx: TestApp;
let superAdmin: TestAccount;
let sa: string;
let schoolA: TestSchool;
let schoolB: TestSchool;
let adminA: string;
let adminB: string;
let studentA: string;
let studentB: string;
const campaigns: Record<
  'shared' | 'onlyB' | 'draft' | 'closed' | 'locality' | 'otherLocality',
  string
> = {
  shared: '',
  onlyB: '',
  draft: '',
  closed: '',
  locality: '',
  otherLocality: '',
};
const DAY = 24 * 60 * 60 * 1000;
const BASE = '/school/district-campaigns';

async function createDistrict(data: {
  title: string;
  status?: 'DRAFT' | 'ACTIVE' | 'CLOSED';
  scope?: 'ALL' | 'LOCALITIES' | 'TENANTS';
  scopeTenantIds?: string[];
  scopeLocalityIds?: number[];
}) {
  const row = await ctx.db.districtCampaign.create({
    data: {
      description: 'Vista del colegio',
      status: 'ACTIVE',
      scope: 'TENANTS',
      startsAt: new Date(Date.now() - DAY),
      endsAt: new Date(Date.now() + 10 * DAY),
      fieldsToUpdate: ['phone'],
      emailMessage: 'Gracias',
      createdByUserId: superAdmin.userId,
      ...data,
    },
  });
  return row.id;
}

beforeAll(async () => {
  ctx = await createTestApp();
  superAdmin = await createSuperAdmin(ctx);
  sa = await loginAs(ctx, superAdmin);
  [schoolA, schoolB] = await Promise.all([
    createSchoolWithAdmin(ctx, sa, 'A'),
    createSchoolWithAdmin(ctx, sa, 'B'),
  ]);
  adminA = await loginAs(ctx, schoolA.admin);
  adminB = await loginAs(ctx, schoolB.admin);

  studentA = await createStudent(ctx, schoolA, { firstNames: 'DeA' });
  await createStudent(ctx, schoolA, { firstNames: 'FaltaDeA' });
  studentB = await createStudent(ctx, schoolB, { firstNames: 'DeB' });

  const both = [schoolA.id, schoolB.id];
  const { neighborhood } = await ctx.db.tenant.findUniqueOrThrow({
    where: { id: schoolA.id },
    include: { neighborhood: true },
  });
  campaigns.shared = await createDistrict({ title: 'Para A y B', scopeTenantIds: both });
  campaigns.onlyB = await createDistrict({ title: 'Solo B', scopeTenantIds: [schoolB.id] });
  campaigns.draft = await createDistrict({
    title: 'Borrador',
    status: 'DRAFT',
    scopeTenantIds: both,
  });
  campaigns.closed = await createDistrict({
    title: 'Cerrada',
    status: 'CLOSED',
    scopeTenantIds: both,
  });
  campaigns.locality = await createDistrict({
    title: 'Por localidad',
    scope: 'LOCALITIES',
    scopeLocalityIds: [neighborhood.localityId],
  });

  const other = await ctx.db.locality.findFirstOrThrow({
    where: { id: { not: neighborhood.localityId } },
  });
  campaigns.otherLocality = await createDistrict({
    title: 'Otra localidad',
    scope: 'LOCALITIES',
    scopeLocalityIds: [other.id],
  });

  for (const [school, studentId] of [
    [schoolA, studentA],
    [schoolB, studentB],
  ] as const) {
    await ctx.tenants.forSchema(school.schemaName).campaignEnrollment.create({
      data: {
        studentId,
        campaignOrigin: 'DISTRICT',
        campaignId: campaigns.shared,
        status: 'UPDATED',
      },
    });
  }
}, 120_000);

afterAll(async () => {
  try {
    if (ctx) {
      await ctx.db.districtCampaign.deleteMany({
        where: { id: { in: Object.values(campaigns).filter(Boolean) } },
      });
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

const get = (url: string, auth = adminA) => ctx.api().get(url).set('Authorization', auth);

describe('Distritales vistas por el colegio', () => {
  it('lista las publicadas que lo alcanzan y cuenta solo a sus estudiantes', async () => {
    // La base de pruebas puede tener otras distritales abiertas: buscamos las de esta suite.
    const { body } = await get(`${BASE}?pageSize=100`).expect(200);
    const mine = body.items.filter((item: { id: string }) =>
      Object.values(campaigns).includes(item.id),
    );
    expect(mine.map((item: { id: string }) => item.id).sort()).toEqual(
      [campaigns.shared, campaigns.closed, campaigns.locality].sort(),
    );
    const shared = mine.find((item: { id: string }) => item.id === campaigns.shared);
    expect(shared).toMatchObject({ title: 'Para A y B', eligible: 2, updated: 1 });
    // Nada que delate qué otros colegios entran en la campaña.
    expect(JSON.stringify(shared)).not.toContain(schoolB.id);
  });

  it('el seguimiento trae solo estudiantes del colegio de la sesión', async () => {
    const url = `${BASE}/${campaigns.shared}/follow-up`;
    const ofA = await get(url).expect(200);
    expect(ofA.body).toMatchObject({ eligible: 2, updated: 1, missing: 1, students: { total: 2 } });
    const names = ofA.body.students.items.map((s: { firstNames: string }) => s.firstNames);
    expect(names.sort()).toEqual(['DeA', 'FaltaDeA']);
    expect(ofA.body.students.items[0].schoolName).toBeNull();

    const ofB = await get(url, adminB).expect(200);
    expect(ofB.body).toMatchObject({ eligible: 1, updated: 1, students: { total: 1 } });
  });

  it.each(['onlyB', 'draft', 'otherLocality'] as const)(
    'responde 404 en detalle y seguimiento: %s',
    async (key) => {
      await get(`${BASE}/${campaigns[key]}`).expect(404);
      await get(`${BASE}/${campaigns[key]}/follow-up`).expect(404);
    },
  );

  it('responde 404 si la campaña no existe', async () => {
    await get(`${BASE}/${randomUUID()}`).expect(404);
  });

  it('no deja al colegio usar las rutas del superadmin', async () => {
    const url = `/district-campaigns/${campaigns.shared}`;
    await ctx.api().patch(url).set('Authorization', adminA).send({ status: 'CLOSED' }).expect(403);
    await get(`/campaigns/DISTRICT/${campaigns.shared}/follow-up`).expect(403);
    await get(BASE, sa).expect(403);
  });
});
