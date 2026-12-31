import { CampaignStatus } from '@nexoedu/shared';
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

let ctx: TestApp;
let superAdmin: TestAccount;
let school: TestSchool;
let admin: string;
let superToken: string;

const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const payload = (title: string, extra: Record<string, unknown> = {}) => ({
  title,
  description: 'Actualiza tu correo.',
  startsAt: future(2),
  endsAt: future(3),
  status: CampaignStatus.DRAFT,
  fieldsToUpdate: ['email'],
  emailMessage: 'Gracias.',
  ...extra,
});
const create = (path: string, token: string, body: object) =>
  ctx.api().post(path).set('Authorization', token).send(body);

beforeAll(async () => {
  ctx = await createTestApp();
  superAdmin = await createSuperAdmin(ctx);
  superToken = await loginAs(ctx, superAdmin);
  school = await createSchoolWithAdmin(ctx, superToken, 'CAT');
  admin = await loginAs(ctx, school.admin);
}, 120_000);

afterAll(async () => {
  try {
    if (ctx) await cleanUp(ctx, [school?.id].filter(Boolean), [superAdmin?.userId]);
    await ctx?.db.districtCampaign.deleteMany({ where: { title: { startsWith: 'Tipo e2e' } } });
  } finally {
    await closeTestApp(ctx);
  }
});

describe('Tipo de campaña (HU-106)', () => {
  it.each([
    ['/campaigns', () => admin],
    ['/district-campaigns', () => superToken],
  ])('%s guarda el tipo y filtra por él', async (path, token) => {
    const scope = path === '/district-campaigns' ? { scope: 'ALL' } : {};
    const health = await create(
      path,
      token(),
      payload('Tipo e2e salud', { ...scope, category: 'HEALTH' }),
    ).expect(201);
    const plain = await create(path, token(), payload('Tipo e2e sin tipo', scope)).expect(201);
    expect(health.body.category).toBe('HEALTH');
    expect(plain.body.category).toBe('DATA_UPDATE');

    const filtered = await ctx
      .api()
      .get(`${path}?category=HEALTH&search=Tipo e2e`)
      .set('Authorization', token())
      .expect(200);
    expect(filtered.body.items.map((item: { id: string }) => item.id)).toEqual([health.body.id]);

    const edited = await ctx
      .api()
      .patch(`${path}/${plain.body.id}`)
      .set('Authorization', token())
      .send({ category: 'EMPLOYMENT' })
      .expect(200);
    expect(edited.body.category).toBe('EMPLOYMENT');

    await create(path, token(), payload('Tipo e2e malo', { ...scope, category: 'BECAS' })).expect(
      400,
    );
  });

  it('Graduados nace como actualización de datos y su tipo está protegido', async () => {
    const list = await ctx.api().get('/campaigns?pageSize=100').set('Authorization', admin);
    const graduates = list.body.items.find(
      (item: { isSystemCampaign: boolean }) => item.isSystemCampaign,
    );
    expect(graduates).toMatchObject({ category: 'DATA_UPDATE', canDiscard: false });
    const response = await ctx
      .api()
      .patch(`/campaigns/${graduates.id}`)
      .set('Authorization', admin)
      .send({ category: 'OTHER' })
      .expect(409);
    expect(response.body.code).toBe('SYSTEM_CAMPAIGN_LOCKED');
    const discarded = await ctx
      .api()
      .delete(`/campaigns/${graduates.id}`)
      .set('Authorization', admin)
      .expect(409);
    expect(discarded.body.code).toBe('SYSTEM_CAMPAIGN_LOCKED');
  });
});

describe('Descartar borrador (HU-107)', () => {
  it.each([
    ['/campaigns', () => admin],
    ['/district-campaigns', () => superToken],
  ])('%s borra un borrador, lo audita y no borra una publicada', async (path, token) => {
    const scope = path === '/district-campaigns' ? { scope: 'ALL' } : {};
    const draft = await create(path, token(), payload('Tipo e2e borrador', scope)).expect(201);
    expect(draft.body.canDiscard).toBe(true);
    const url = `${path}/${draft.body.id}`;
    await ctx.api().delete(url).set('Authorization', token()).expect(204);
    await ctx.api().get(url).set('Authorization', token()).expect(404);
    await ctx.api().delete(url).set('Authorization', token()).expect(404);
    const audit = await ctx.db.auditLog.findFirst({
      where: { action: 'CAMPAIGN_DISCARDED', entityId: draft.body.id },
    });
    expect(audit).not.toBeNull();

    const published = await create(
      path,
      token(),
      payload('Tipo e2e publicada', { ...scope, status: CampaignStatus.ACTIVE }),
    ).expect(201);
    const publishedUrl = `${path}/${published.body.id}`;
    const rejected = await ctx.api().delete(publishedUrl).set('Authorization', token()).expect(409);
    expect(rejected.body.code).toBe('CAMPAIGN_NOT_DRAFT');
    // Tampoco por la puerta de atrás: devolverla a borrador.
    await ctx
      .api()
      .patch(publishedUrl)
      .set('Authorization', token())
      .send({ status: CampaignStatus.DRAFT })
      .expect(400);
  });

  it('un estudiante o el admin no pueden descartar una distrital', async () => {
    const draft = await create(
      '/district-campaigns',
      superToken,
      payload('Tipo e2e ajena', { scope: 'ALL' }),
    ).expect(201);
    await ctx
      .api()
      .delete(`/district-campaigns/${draft.body.id}`)
      .set('Authorization', admin)
      .expect(403);
  });
});
