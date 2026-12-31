import { randomUUID } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { runWithRequestContext } from '../src/common/context/request-context';
import { tenantSql } from '../src/tenant-platform/tenant-sql';
import { MailService } from '../src/infrastructure/mail/mail.service';
import { EligibilityService } from '../src/modules/campaigns/eligibility.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';
import { cleanUp } from './helpers/db';
import {
  createSchoolWithAdmin,
  createStudent,
  createSuperAdmin,
  loginAs,
  type TestSchool,
} from './helpers/fixtures';

let ctx: TestApp;
let a: TestSchool;
let b: TestSchool;
let adminA: string;
let adminB: string;
let sa: string;
let graduates: string;
let district: string;
let neverEnrolled: Awaited<ReturnType<typeof addStudent>>;
let enrolled: Awaited<ReturnType<typeof addStudent>>;
let ineligible: Awaited<ReturnType<typeof addStudent>>;
const users: string[] = [];
const mail = vi.fn<MailService['sendReminder']>();
const post = (origin: 'INSTITUTIONAL' | 'DISTRICT', id: string, auth = adminA) =>
  ctx.api().post(`/campaigns/${origin}/${id}/remind`).set('Authorization', auth);

async function addStudent(
  school: TestSchool,
  status: 'ACTIVE' | 'PENDING_ACTIVATION' | 'DISABLED',
  ready = true,
) {
  const email = `cuenta-${randomUUID()}@example.test`;
  const user = await ctx.db.user.create({ data: { email, status } });
  users.push(user.id);
  const id = await createStudent(ctx, school);
  await ctx.tenants.forSchema(school.schemaName).student.update({
    where: { id },
    data: { userId: user.id, gradeCode: ready ? '11' : '10', readyToGraduate: ready },
  });
  return { id, userId: user.id, email };
}

beforeAll(async () => {
  ctx = await createTestApp();
  vi.spyOn(ctx.app.get(MailService), 'sendReminder').mockImplementation(mail);
  const superAdmin = await createSuperAdmin(ctx);
  users.push(superAdmin.userId);
  sa = await loginAs(ctx, superAdmin);
  [a, b] = await Promise.all([
    createSchoolWithAdmin(ctx, sa, 'Recordatorios-A'),
    createSchoolWithAdmin(ctx, sa, 'Recordatorios-B'),
  ]);
  [adminA, adminB] = await Promise.all([loginAs(ctx, a.admin), loginAs(ctx, b.admin)]);
  const db = ctx.tenants.forSchema(a.schemaName);
  graduates = (await db.campaign.findFirstOrThrow({ where: { systemKey: 'GRADUATES' } })).id;
  neverEnrolled = await addStudent(a, 'ACTIVE');
  enrolled = await addStudent(a, 'ACTIVE');
  const updated = await addStudent(a, 'ACTIVE');
  await addStudent(a, 'PENDING_ACTIVATION');
  await addStudent(a, 'DISABLED');
  ineligible = await addStudent(a, 'ACTIVE', false);
  await addStudent(b, 'ACTIVE');
  await db.campaignEnrollment.createMany({
    data: [
      {
        studentId: enrolled.id,
        campaignId: graduates,
        campaignOrigin: 'INSTITUTIONAL',
        status: 'ENROLLED',
      },
      {
        studentId: updated.id,
        campaignId: graduates,
        campaignOrigin: 'INSTITUTIONAL',
        status: 'UPDATED',
      },
    ],
  });
  district = (
    await ctx.db.districtCampaign.create({
      data: {
        title: 'Recordatorio distrital',
        description: '',
        status: 'ACTIVE',
        scope: 'TENANTS',
        scopeTenantIds: [b.id],
        startsAt: new Date('2020-01-01Z'),
        endsAt: new Date('2099-01-01Z'),
        createdByUserId: superAdmin.userId,
        emailMessage: '',
        fieldsToUpdate: ['phone'],
      },
    })
  ).id;
}, 120_000);

beforeEach(() => {
  mail.mockReset();
  mail.mockResolvedValue(true);
});

afterAll(async () => {
  try {
    if (ctx) {
      if (district) await ctx.db.districtCampaign.delete({ where: { id: district } });
      await cleanUp(ctx, [a?.id, b?.id].filter(Boolean), users);
    }
  } finally {
    await closeTestApp(ctx);
  }
}, 60_000);

it('respeta el origen y el colegio de la sesión', async () => {
  await post('INSTITUTIONAL', graduates, adminB).expect(404);
  await post('INSTITUTIONAL', graduates, sa).expect(403);
  await post('DISTRICT', district, adminA).expect(403);
  await post('DISTRICT', randomUUID(), sa).expect(404);
  // Graduados es del sistema: ni su admin la puede eliminar (HU-107).
  await ctx.api().delete(`/campaigns/${graduates}`).set('Authorization', adminA).expect(409);
  expect(mail).not.toHaveBeenCalled();
});

it('muestra Graduados solo a elegibles y concede un único envío concurrente', async () => {
  const eligibility = ctx.app.get(EligibilityService);
  const list = (id: string) =>
    runWithRequestContext(
      {
        correlationId: randomUUID(),
        ip: '127.0.0.1',
        tenant: {
          id: a.id,
          schemaName: a.schemaName,
          accessMode: 'NORMAL',
        },
      },
      () => eligibility.listEligibleCampaigns(id),
    );
  expect(await list(neverEnrolled.id)).toEqual(
    expect.arrayContaining([expect.objectContaining({ id: graduates })]),
  );
  expect(await list(ineligible.id)).toEqual([]);
  const results = await Promise.all([
    post('INSTITUTIONAL', graduates),
    post('INSTITUTIONAL', graduates),
  ]);
  expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(results.find(({ status }) => status === 200)?.body).toEqual({
    notified: 2,
    emailsQueued: 2,
    skippedPendingActivation: 1,
  });
  const [campaign] = await ctx.db.$queryRaw<{ lastReminderAt: Date }[]>`
    SELECT last_reminder_at AT TIME ZONE 'UTC' AS "lastReminderAt"
    FROM ${tenantSql(a.schemaName)}.campaigns WHERE id = ${graduates}::uuid
  `;
  expect(results.find(({ status }) => status === 409)?.body).toMatchObject({
    code: 'REMINDER_TOO_SOON',
    details: {
      nextAllowedAt: new Date(campaign!.lastReminderAt.getTime() + 86_400_000).toISOString(),
    },
  });
  expect(mail.mock.calls.map(([message]) => message.to).sort()).toEqual(
    [neverEnrolled.email, enrolled.email].sort(),
  );
  for (const [message, jobId] of mail.mock.calls) {
    expect(jobId).toMatch(/^reminder_[\da-f-]+_[\da-f-]+_\d{4}-\d{2}-\d{2}$/);
    expect(message.data).toMatchObject({
      endsAt: '',
      campaignUrl: 'http://web.test/student/campaigns',
    });
  }
  const notifications = await ctx.db.notification.findMany({
    where: { tenantId: a.id, type: 'CAMPAIGN_REMINDER' },
  });
  expect(notifications.map(({ userId }) => userId).sort()).toEqual(
    [neverEnrolled.userId, enrolled.userId].sort(),
  );
  const audit = await ctx.db.auditLog.findFirstOrThrow({
    where: { tenantId: a.id, action: 'CAMPAIGN_REMINDER_SENT' },
  });
  expect(audit).toMatchObject({
    entityId: null,
    metadata: { notified: 2, emailsQueued: 2, skippedPendingActivation: 1 },
  });
});

it('restaura la fecha anterior si fallan los avisos y mantiene la reserva ante un fallo de correo', async () => {
  const previous = new Date(Date.now() - 25 * 3_600_000);
  await ctx.db.$executeRaw`
    UPDATE public.district_campaigns SET last_reminder_at = ${previous.toISOString()}::timestamptz
    WHERE id = ${district}::uuid
  `;
  const notifications = vi.spyOn(ctx.app.get(NotificationsService), 'notifyMany');
  notifications.mockRejectedValueOnce(new ConflictException('No se pudieron guardar los avisos'));
  try {
    const failure = await post('DISTRICT', district, sa);
    expect(failure.body).toMatchObject({ statusCode: 500, code: 'INTERNAL_ERROR' });
  } finally {
    notifications.mockRestore();
  }
  const [restored] = await ctx.db.$queryRaw<{ lastReminderAt: Date }[]>`
    SELECT last_reminder_at AT TIME ZONE 'UTC' AS "lastReminderAt"
    FROM public.district_campaigns WHERE id = ${district}::uuid
  `;
  expect(restored?.lastReminderAt).toEqual(previous);
  expect(mail).not.toHaveBeenCalled();
  mail.mockRejectedValueOnce(new Error('Proveedor caído'));
  const { body } = await post('DISTRICT', district, sa).expect(200);
  expect(body).toEqual({ notified: 1, emailsQueued: 0, skippedPendingActivation: 0 });
  await post('DISTRICT', district, sa).expect(409);
  expect(mail).toHaveBeenCalledTimes(1);
  const saved = await ctx.db.notification.findMany({
    where: { tenantId: null, type: 'CAMPAIGN_REMINDER', userId: { in: users } },
  });
  expect(saved).toHaveLength(1);
  expect(saved[0]?.userId).not.toBe(neverEnrolled.userId);
});
