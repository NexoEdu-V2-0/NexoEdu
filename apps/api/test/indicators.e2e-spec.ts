import { randomInt, randomUUID } from 'node:crypto';
import { StudentStatus, type DistrictIndicators, type SchoolIndicators } from '@nexoedu/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PasswordHasher } from '../src/core/auth/password-hasher';
import { bogotaToday } from '../src/modules/campaigns/eligibility.rules';
import { MetricsRunner } from '../src/modules/indicators/metrics-runner.service';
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
import { asBinary, readRows } from './helpers/xlsx';

/** Endpoints de indicadores (HU-53) contra Postgres real, con dos colegios. */

let ctx: TestApp;
let runner: MetricsRunner;
let superAdmin: TestAccount;
let schoolA: TestSchool;
let schoolB: TestSchool;
let sa: string;
let adminA: string;
let student: string;
let districtCampaignId: string;
const userIds: string[] = [];

const DAY = 24 * 60 * 60 * 1000;
const today = bogotaToday(new Date());
const metricDate = new Date(`${today}T00:00:00Z`);

const get = (path: string, token: string) => ctx.api().get(path).set('Authorization', token);

beforeAll(async () => {
  ctx = await createTestApp();
  runner = ctx.app.get(MetricsRunner);
  superAdmin = await createSuperAdmin(ctx);
  sa = await loginAs(ctx, superAdmin);
  schoolA = await createSchoolWithAdmin(ctx, sa, 'A');
  schoolB = await createSchoolWithAdmin(ctx, sa, 'B');
  for (let i = 0; i < 6; i++) await createStudent(ctx, schoolA);
  for (let i = 0; i < 2; i++) await createStudent(ctx, schoolB);
  adminA = await loginAs(ctx, schoolA.admin);

  // Un estudiante con sesión, para revisar que no entre al tablero.
  const password = `Prueba-${randomInt(100_000, 999_999)}-${randomUUID().slice(0, 6)}`;
  const account = { email: `ind-${randomUUID().slice(0, 8)}@example.test`, password };
  const user = await ctx.db.user.create({
    data: {
      email: account.email,
      status: 'ACTIVE',
      passwordHash: await new PasswordHasher().hash(password),
    },
  });
  userIds.push(user.id);
  await ctx.db.tenantMembership.create({
    data: { userId: user.id, tenantId: schoolA.id, role: 'STUDENT' },
  });
  student = await loginAs(ctx, { userId: user.id, ...account });

  districtCampaignId = (
    await ctx.db.districtCampaign.create({
      data: {
        title: 'Tableros',
        description: 'Campaña de prueba',
        status: 'ACTIVE',
        startsAt: new Date(Date.now() - 2 * DAY),
        endsAt: new Date(Date.now() + 10 * DAY),
        fieldsToUpdate: ['phone'],
        emailMessage: 'Gracias',
        createdByUserId: superAdmin.userId,
        criteriaStatuses: [StudentStatus.ACTIVE],
        scope: 'TENANTS',
        scopeTenantIds: [schoolA.id, schoolB.id],
      },
    })
  ).id;
}, 120_000);

afterAll(async () => {
  try {
    if (ctx) {
      await vi.waitFor(() => expect(runner.isRunning()).toBe(false), { timeout: 30_000 });
      await ctx.db.districtMetricDaily.deleteMany({ where: { metricDate } });
      await ctx.db.districtCampaign.deleteMany({ where: { id: districtCampaignId } });
      await cleanUp(
        ctx,
        [schoolA?.id, schoolB?.id].filter(Boolean),
        [superAdmin?.userId, ...userIds].filter(Boolean),
      );
    }
  } finally {
    await closeTestApp(ctx);
  }
}, 60_000);

describe('Endpoints de indicadores', () => {
  it('antes del primer cálculo responde sin cortes', async () => {
    const { body } = await get('/indicators/school', adminA).expect(200);
    expect(body).toMatchObject({
      tenantId: schoolA.id,
      lastMetricDate: null,
      studentsTotal: { latest: 0, series: [], byGrade: [] },
      campaigns: [],
    });
  });

  it('el recálculo responde 202 y deja los datos listos', async () => {
    const response = await ctx
      .api()
      .post('/indicators/recalculate')
      .set('Authorization', sa)
      .expect(202);
    expect(response.body).toEqual({ metricDate: today });
    await vi.waitFor(() => expect(runner.isRunning()).toBe(false), { timeout: 30_000 });
    expect(
      await ctx.db.auditLog.count({
        where: { action: 'METRICS_RECALCULATED', actorUserId: superAdmin.userId },
      }),
    ).toBe(1);

    const body = (await get('/indicators/school', adminA).expect(200)).body as SchoolIndicators;
    expect(body.lastMetricDate).toBe(today);
    // El colegio ve sus números reales y solo los suyos (B tiene otros 2).
    expect(body.studentsTotal).toMatchObject({
      latest: 6,
      series: [{ date: today, value: 6 }],
      byGrade: [{ value: '9', count: 6 }],
    });
    expect(body.campaigns).toMatchObject([
      {
        campaignId: districtCampaignId,
        origin: 'DISTRICT',
        title: 'Tableros',
        active: true,
        latest: { eligible: 6, enrolled: 0, updated: 0 },
      },
    ]);
  });

  it('el distrito oculta los conteos pequeños, también por colegio', async () => {
    const { body } = await get(`/indicators/district?campaignId=${districtCampaignId}`, sa).expect(
      200,
    );
    const district = body as DistrictIndicators;
    expect(district.campaignId).toBe(districtCampaignId);
    expect(district.campaigns.map((c) => c.latest.eligible)).toEqual([8]);
    const rows = Object.fromEntries(district.schools.map((row) => [row.tenantId, row]));
    expect(rows[schoolA.id]).toMatchObject({ studentsTotal: 6, campaign: { eligible: 6 } });
    expect(rows[schoolB.id]).toMatchObject({ studentsTotal: 'LT5', campaign: { eligible: 'LT5' } });
    expect(district.activeSchools).toBeGreaterThanOrEqual(2);
  });

  it('filtra por localidad y deja vacíos los cortes que no existen por localidad', async () => {
    const neighborhood = await ctx.db.neighborhood.findFirstOrThrow({ where: { isActive: true } });
    const { body } = await get(
      `/indicators/district?localityId=${neighborhood.localityId}`,
      sa,
    ).expect(200);
    const district = body as DistrictIndicators;
    expect(district.studentsTotal.byGrade).toEqual([]);
    expect(district.studentsTotal.byNeighborhood.length).toBeGreaterThan(0);
    expect(district.schools.every((s) => s.locality.id === neighborhood.localityId)).toBe(true);
  });

  it.each(['from=2026-05-02&to=2026-05-01', 'from=2025-01-01&to=2026-01-02', 'from=2026-02-30'])(
    'responde 400 con %s',
    async (query) => {
      const response = await get(`/indicators/school?${query}`, adminA).expect(400);
      expect(response.body.code).toBe('VALIDATION_FAILED');
    },
  );

  it('responde 404 con una campaña distrital que no existe', async () => {
    await get(`/indicators/district?campaignId=${randomUUID()}`, sa).expect(404);
  });

  it('exporta los dos tableros a Excel con los mismos filtros (HU-57)', async () => {
    const school = await asBinary(get('/indicators/school.xlsx', adminA)).expect(200);
    expect(school.headers['content-type']).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(school.headers['content-disposition']).toContain(
      `indicadores-institucion-${today}.xlsx`,
    );
    const schoolRows = await readRows(school);
    expect(schoolRows[0]?.slice(0, 2)).toEqual(['Fecha', 'Indicador']);
    expect(schoolRows).toContainEqual([today, 'Estudiantes', 'Total', '', '', 6]);

    const district = await asBinary(
      get(`/indicators/district.xlsx?campaignId=${districtCampaignId}`, sa),
    ).expect(200);
    expect(district.headers['content-disposition']).toContain(`indicadores-distrito-${today}.xlsx`);
    const districtRows = await readRows(district);
    expect(districtRows).toContainEqual([
      today,
      'Estudiantes',
      'Institución',
      schoolB.name,
      '',
      'menos de 5',
    ]);
    expect(districtRows.map((row) => row[1])).toContain('Participación en campaña: Tableros');

    await get('/indicators/school.xlsx?from=2026-05-02&to=2026-05-01', adminA).expect(400);
    await get('/indicators/school.xlsx', student).expect(403);
    await get('/indicators/district.xlsx', adminA).expect(403);
  });

  it('cada rol solo entra a lo suyo', async () => {
    await get('/indicators/school', student).expect(403);
    await get('/indicators/district', adminA).expect(403);
    await ctx.api().post('/indicators/recalculate').set('Authorization', adminA).expect(403);
  });

  it('responde 409 si ya hay un cálculo en curso', async () => {
    const running = runner.runForDate(today, 'all');
    const response = await ctx
      .api()
      .post('/indicators/recalculate')
      .set('Authorization', sa)
      .expect(409);
    expect(response.body.code).toBe('METRICS_RUN_IN_PROGRESS');
    await running;
  });
});
