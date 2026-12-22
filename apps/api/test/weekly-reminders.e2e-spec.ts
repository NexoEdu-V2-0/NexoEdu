import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { MailService } from '../src/infrastructure/mail/mail.service';
import { WeeklyRemindersService } from '../src/modules/campaigns/weekly-reminders.service';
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
const users: string[] = [];
const emails: Record<string, string> = {};
const mail = vi.fn<MailService['sendReminder']>().mockResolvedValue(true);

/** Correos que la última corrida mandó a las cuentas de esta suite. */
const sentTo = () => {
  const mine = new Map(Object.entries(emails).map(([name, email]) => [email, name]));
  return mail.mock.calls
    .map(([message]) => ({ name: mine.get(message.to), data: message.data }))
    .filter(({ name }) => name !== undefined);
};

async function addStudent(
  name: string,
  school: TestSchool,
  options: {
    account?: 'ACTIVE' | 'PENDING_ACTIVATION';
    status?: 'ACTIVE' | 'INACTIVE';
    ready?: boolean;
    fresh?: boolean;
  } = {},
) {
  const { account = 'ACTIVE', status = 'ACTIVE', ready = false, fresh = false } = options;
  emails[name] = `${name}-${randomUUID()}@example.test`;
  const user = await ctx.db.user.create({ data: { email: emails[name], status: account } });
  users.push(user.id);
  const id = await createStudent(ctx, school);
  await ctx.tenants.forSchema(school.schemaName).student.update({
    where: { id },
    data: {
      userId: user.id,
      status,
      gradeCode: ready ? '11' : '9',
      readyToGraduate: ready,
      dataUpdatedAt: fresh ? new Date() : null,
    },
  });
}

beforeAll(async () => {
  ctx = await createTestApp();
  vi.spyOn(ctx.app.get(MailService), 'sendReminder').mockImplementation(mail);
  const superAdmin = await createSuperAdmin(ctx);
  users.push(superAdmin.userId);
  const sa = await loginAs(ctx, superAdmin);
  [a, b] = await Promise.all([
    createSchoolWithAdmin(ctx, sa, 'Semanal-A'),
    createSchoolWithAdmin(ctx, sa, 'Semanal-B'),
  ]);
  // Debe Graduados (y además está en rojo: igual le llega un solo correo).
  await addStudent('graduando', a, { ready: true });
  await addStudent('enRojo', a);
  await addStudent('alDia', a, { fresh: true });
  await addStudent('inactivo', a, { status: 'INACTIVE', ready: true });
  await addStudent('sinActivar', a, { account: 'PENDING_ACTIVATION', ready: true });
  await addStudent('deOtroColegio', b, { ready: true });
}, 60_000);

afterAll(async () => {
  try {
    await cleanUp(ctx, [a?.tenantId, b?.tenantId].filter(Boolean) as string[], users);
  } finally {
    await closeTestApp(ctx);
  }
}, 60_000);

it('manda un correo por estudiante, cada uno con los datos de su colegio', async () => {
  await ctx.app.get(WeeklyRemindersService).run();

  const sent = sentTo();
  expect(sent.map(({ name }) => name).sort()).toEqual(['deOtroColegio', 'enRojo', 'graduando']);
  const byName = Object.fromEntries(sent.map(({ name, data }) => [name, data]));
  expect(byName.graduando?.campaignTitle).not.toBe('');
  expect(byName.graduando?.schoolName).toContain('Semanal-A');
  expect(byName.deOtroColegio?.schoolName).toContain('Semanal-B');
  expect(byName.enRojo?.campaignTitle).toBe('');
  expect(byName.enRojo?.campaignUrl).toBe('http://web.test/student/profile');
});

it('no repite si se vuelve a correr en la misma semana', async () => {
  mail.mockClear();
  await ctx.app.get(WeeklyRemindersService).run();
  expect(sentTo()).toEqual([]);
});
