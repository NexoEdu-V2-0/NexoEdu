import { randomInt, randomUUID } from 'node:crypto';
import { MetricKey, StudentStatus } from '@nexoedu/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bogotaToday } from '../src/modules/campaigns/eligibility.rules';
import { MetricsRunner } from '../src/modules/indicators/metrics-runner.service';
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
 * Cálculo de métricas (HU-53) contra Postgres real, con dos colegios de pocos
 * estudiantes conocidos.
 */

let ctx: TestApp;
let runner: MetricsRunner;
let superAdmin: TestAccount;
let schoolA: TestSchool;
let schoolB: TestSchool;
let neverUpdated: string;
let districtCampaignId: string;
let institutionalId: string;

const DAY = 24 * 60 * 60 * 1000;
const today = bogotaToday(new Date());
const metricDate = new Date(`${today}T00:00:00Z`);
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

async function addStudent(
  school: TestSchool,
  data: { status?: StudentStatus; dataUpdatedAt: Date | null },
): Promise<string> {
  const neighborhood = await ctx.db.neighborhood.findFirstOrThrow({ where: { isActive: true } });
  const student = await ctx.tenants.forSchema(school.schemaName).student.create({
    data: {
      userId: randomUUID(),
      documentTypeCode: 'TI',
      documentNumber: String(randomInt(1_000_000_000, 9_999_999_999)),
      firstNames: 'Estudiante',
      lastNames: 'Métricas',
      birthDate: new Date('2012-05-10'),
      genderCode: 'F',
      email: `met-${randomUUID().slice(0, 8)}@example.test`,
      localityId: neighborhood.localityId,
      neighborhoodId: neighborhood.id,
      gradeCode: '9',
      ...data,
    },
    select: { id: true },
  });
  return student.id;
}

/** Filas totales de un indicador en un colegio: `{ categoría: valor }`. */
async function totals(school: TestSchool, metricKey: MetricKey) {
  const rows = await ctx.db.schoolMetricDaily.findMany({
    where: { tenantId: school.id, metricDate, metricKey, dimensionKey: 'all' },
  });
  return Object.fromEntries(rows.map((row) => [row.category, row.value.toNumber()]));
}

/** Calcula el día y exige que los dos colegios de la prueba salgan bien. */
async function run() {
  const report = await runner.runForDate(today, 'all');
  const mine = report.schools.filter((s) => [schoolA.id, schoolB.id].includes(s.tenantId));
  expect(mine.map((s) => s.ok)).toEqual([true, true]);
  expect(report.districtOk).toBe(true);
}

beforeAll(async () => {
  ctx = await createTestApp();
  runner = ctx.app.get(MetricsRunner);
  superAdmin = await createSuperAdmin(ctx);
  const sa = await loginAs(ctx, superAdmin);
  schoolA = await createSchoolWithAdmin(ctx, sa, 'A');
  schoolB = await createSchoolWithAdmin(ctx, sa, 'B');

  await addStudent(schoolA, { dataUpdatedAt: daysAgo(1) });
  await addStudent(schoolA, { dataUpdatedAt: daysAgo(120) });
  neverUpdated = await addStudent(schoolA, { dataUpdatedAt: null });
  await addStudent(schoolA, { status: StudentStatus.ALUMNI, dataUpdatedAt: daysAgo(400) });
  const retired = await addStudent(schoolA, {
    status: StudentStatus.INACTIVE,
    dataUpdatedAt: null,
  });
  const senior = await addStudent(schoolB, { dataUpdatedAt: daysAgo(1) });
  await addStudent(schoolB, { status: StudentStatus.ALUMNI, dataUpdatedAt: null });

  const campaign = {
    title: 'Métricas',
    description: 'Campaña de prueba',
    status: 'ACTIVE' as const,
    startsAt: daysAgo(2),
    endsAt: new Date(Date.now() + 10 * DAY),
    fieldsToUpdate: ['phone'],
    emailMessage: 'Gracias',
    createdByUserId: superAdmin.userId,
    criteriaStatuses: [StudentStatus.ACTIVE],
  };
  const db = ctx.tenants.forSchema(schoolA.schemaName);
  institutionalId = (await db.campaign.create({ data: campaign })).id;
  districtCampaignId = (
    await ctx.db.districtCampaign.create({
      data: { ...campaign, scope: 'TENANTS', scopeTenantIds: [schoolA.id, schoolB.id] },
    })
  ).id;
  // Se inscribió antes de retirarse: no debe contar en la participación.
  await db.campaignEnrollment.create({
    data: {
      studentId: retired,
      campaignOrigin: 'INSTITUTIONAL',
      campaignId: institutionalId,
      status: 'UPDATED',
    },
  });
  // El de B pasa a la promoción del año y ya cumplió Graduados y la distrital.
  const dbB = ctx.tenants.forSchema(schoolB.schemaName);
  await dbB.student.update({
    where: { id: senior },
    data: { gradeCode: '11', readyToGraduate: true, groupName: '11A' },
  });
  const graduates = await dbB.campaign.findFirstOrThrow({ where: { systemKey: 'GRADUATES' } });
  await dbB.campaignEnrollment.createMany({
    data: [
      { campaignOrigin: 'INSTITUTIONAL' as const, campaignId: graduates.id },
      { campaignOrigin: 'DISTRICT' as const, campaignId: districtCampaignId },
    ].map((ref) => ({ ...ref, studentId: senior, status: 'UPDATED' as const })),
  });
  await run();
}, 120_000);

afterAll(async () => {
  try {
    if (ctx) {
      await ctx.db.districtMetricDaily.deleteMany({ where: { metricDate } });
      await ctx.db.districtCampaign.deleteMany({ where: { id: districtCampaignId } });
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

describe('Métricas diarias', () => {
  it('cuenta estudiantes, semáforo y ocupación de cada colegio', async () => {
    expect(await totals(schoolA, MetricKey.STUDENTS_TOTAL)).toEqual({ all: 4 });
    expect(await totals(schoolA, MetricKey.STUDENTS_BY_STATUS)).toEqual({
      ACTIVE: 3,
      ALUMNI: 1,
      INACTIVE: 1,
    });
    expect(await totals(schoolA, MetricKey.FRESHNESS_BY_LIGHT)).toEqual({
      GREEN: 1,
      YELLOW: 1,
      RED: 2,
    });
    expect(await totals(schoolA, MetricKey.ALUMNI_OCCUPATION)).toEqual({
      STUDYING: 0,
      WORKING: 0,
      BOTH: 0,
      NEITHER: 0,
      UNKNOWN: 1,
    });
    expect(await totals(schoolA, MetricKey.GRADUATES_PROGRESS)).toEqual({
      eligible: 0,
      enrolled: 0,
      updated: 0,
    });
    expect(await totals(schoolB, MetricKey.GRADUATES_PROGRESS)).toEqual({
      eligible: 1,
      enrolled: 1,
      updated: 1,
    });
  });

  it('quien se retiró no cuenta en la participación, aunque se hubiera inscrito', async () => {
    const rows = await ctx.db.schoolMetricDaily.findMany({
      where: { tenantId: schoolA.id, metricDate, dimensionValue: institutionalId },
    });
    expect(Object.fromEntries(rows.map((row) => [row.category, row.value.toNumber()]))).toEqual({
      eligible: 3,
      enrolled: 0,
      updated: 0,
    });
  });

  it('mueve la marca de agua de cada colegio calculado', async () => {
    const marks = await ctx.db.schoolMetricsWatermark.findMany({
      where: { tenantId: { in: [schoolA.id, schoolB.id] } },
    });
    expect(marks.map((mark) => mark.lastMetricDate)).toEqual([metricDate, metricDate]);
  });

  it('el distrito suma los colegios y deja por fuera las campañas institucionales', async () => {
    const school = await ctx.db.schoolMetricDaily.aggregate({
      where: { metricDate, metricKey: MetricKey.STUDENTS_TOTAL, dimensionKey: 'all' },
      _sum: { value: true },
    });
    const district = await ctx.db.districtMetricDaily.findFirstOrThrow({
      where: { metricDate, metricKey: MetricKey.STUDENTS_TOTAL, dimensionKey: 'all' },
    });
    expect(district.value.toNumber()).toBe(school._sum.value?.toNumber());

    const eligible = await ctx.db.districtMetricDaily.findFirstOrThrow({
      where: { metricDate, category: 'eligible', dimensionValue: districtCampaignId },
    });
    expect(eligible.value.toNumber()).toBe(4);
    const updated = await ctx.db.districtMetricDaily.findFirstOrThrow({
      where: { metricDate, category: 'updated', dimensionValue: districtCampaignId },
    });
    expect(updated.value.toNumber()).toBe(1);
    expect(
      await ctx.db.districtMetricDaily.count({ where: { metricDate, dimensionKey: 'group' } }),
    ).toBe(0);
    expect(
      await ctx.db.schoolMetricDaily.count({ where: { dimensionValue: institutionalId } }),
    ).toBe(3);
    expect(
      await ctx.db.districtMetricDaily.count({ where: { dimensionValue: institutionalId } }),
    ).toBe(0);
  });

  it('recalcular el mismo día no deja filas de cortes que bajaron a cero', async () => {
    const redGrade = {
      tenantId: schoolA.id,
      metricDate,
      metricKey: MetricKey.FRESHNESS_BY_LIGHT,
      category: 'RED',
      dimensionKey: 'grade',
      dimensionValue: '9',
    };
    expect(await ctx.db.schoolMetricDaily.count({ where: redGrade })).toBe(1);

    await ctx.tenants
      .forSchema(schoolA.schemaName)
      .student.update({ where: { id: neverUpdated }, data: { dataUpdatedAt: new Date() } });
    await run();

    expect(await ctx.db.schoolMetricDaily.count({ where: redGrade })).toBe(0);
    expect(await totals(schoolA, MetricKey.FRESHNESS_BY_LIGHT)).toEqual({
      GREEN: 2,
      YELLOW: 1,
      RED: 1,
    });
  });
});
