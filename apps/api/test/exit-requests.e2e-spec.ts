import { randomInt, randomUUID } from 'node:crypto';
import { ErrorCode, type CreateStudentRequest, type StudentDetail } from '@nexoedu/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PasswordHasher } from '../src/core/auth/password-hasher';
import { MailService } from '../src/infrastructure/mail/mail.service';
import { buildImportCsv, validImportRow } from './fixtures/imports/import-files';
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
 * Traslados y retiros (ADR 0017) contra Postgres real: el estudiante lo pide, su
 * colegio responde o lo retira directamente, y el colegio nuevo lo matricula con
 * su mismo usuario.
 */

const GUARDIAN = {
  fullName: 'Acudiente Ficticio',
  documentTypeCode: 'CC',
  documentNumber: '900100200',
  relationship: 'Madre',
};
const MINOR = '2012-05-10';
const ADULT = '2005-05-10';

let ctx: TestApp;
let superAdmin: TestAccount;
let superAdminAuth: string;
let schoolA: TestSchool;
let schoolB: TestSchool;
let adminA: string;
let adminB: string;
let place: { localityId: number; neighborhoodId: number; localityName: string; name: string };
const send = vi.fn();

beforeAll(async () => {
  ctx = await createTestApp();
  // Espiamos los correos sin quitar el envío (en pruebas solo va a la consola).
  const mail = ctx.app.get(MailService);
  const original = mail.send.bind(mail);
  vi.spyOn(mail, 'send').mockImplementation((message, options) => {
    send(message);
    return original(message, options);
  });
  superAdmin = await createSuperAdmin(ctx);
  superAdminAuth = await loginAs(ctx, superAdmin);
  schoolA = await createSchoolWithAdmin(ctx, superAdminAuth, 'SaleA');
  schoolB = await createSchoolWithAdmin(ctx, superAdminAuth, 'EntraB');
  adminA = await loginAs(ctx, schoolA.admin);
  adminB = await loginAs(ctx, schoolB.admin);
  const neighborhood = await ctx.db.neighborhood.findFirstOrThrow({
    where: { isActive: true },
    include: { locality: true },
  });
  place = {
    localityId: neighborhood.localityId,
    neighborhoodId: neighborhood.id,
    localityName: neighborhood.locality.name,
    name: neighborhood.name,
  };
}, 120_000);

afterAll(async () => {
  try {
    if (ctx)
      await cleanUp(
        ctx,
        [schoolA?.id, schoolB?.id].filter(Boolean),
        [superAdmin?.userId].filter(Boolean),
      );
  } finally {
    await closeTestApp(ctx);
  }
}, 60_000);

/** Datos de un alta ficticia. */
function newStudent(overrides: Partial<CreateStudentRequest> = {}): CreateStudentRequest {
  return {
    documentTypeCode: 'TI',
    documentNumber: String(randomInt(1_000_000_000, 9_999_999_999)),
    firstNames: 'Prueba',
    lastNames: 'Traslado',
    birthDate: MINOR,
    genderCode: 'F',
    email: `est-${randomUUID().slice(0, 8)}@example.test`,
    localityId: place.localityId,
    neighborhoodId: place.neighborhoodId,
    gradeCode: '9',
    ...overrides,
  };
}

const post = (path: string, auth: string, body: object = {}) =>
  ctx.api().post(path).set('Authorization', auth).send(body);
const get = (path: string, auth: string) => ctx.api().get(path).set('Authorization', auth);

/** Matricula por la API y busca su cuenta. */
async function enroll(input: CreateStudentRequest, auth = adminA) {
  const { body } = await post('/students', auth, input).expect(201);
  const profile = await ctx.db.studentProfile.findUniqueOrThrow({
    where: { documentNumber: input.documentNumber },
  });
  return { student: body as StudentDetail, userId: profile.userId };
}

/** Estudiante con la cuenta activa, el consentimiento dado y la sesión abierta. */
async function enrollWithSession(overrides: Partial<CreateStudentRequest> = {}) {
  const input = newStudent(overrides);
  const { student, userId } = await enroll(input);
  const password = `Prueba-${randomUUID()}`;
  await ctx.db.user.update({
    where: { id: userId },
    data: {
      status: 'ACTIVE',
      passwordHash: await ctx.app.get(PasswordHasher).hash(password),
    },
  });
  const account = { userId, email: input.email, password };
  const auth = await loginAs(ctx, account);
  await consent(auth, input.birthDate === MINOR);
  return { input, student, account, auth };
}

const consent = (auth: string, minor: boolean) =>
  post(
    '/consents',
    auth,
    minor ? { givenBy: 'GUARDIAN', guardian: GUARDIAN } : { givenBy: 'STUDENT' },
  ).expect(201);

const membershipsOf = (userId: string) =>
  ctx.db.tenantMembership.findMany({ where: { userId }, orderBy: { startedAt: 'asc' } });

describe('Mis trámites', () => {
  it('un menor pide el traslado con su acudiente, lo rechazan, lo cancela y lo vuelve a pedir', async () => {
    const { auth, student, account } = await enrollWithSession();
    expect((await get('/me/exit-requests', auth).expect(200)).body).toEqual({
      canRequest: true,
      requiresGuardian: true,
      items: [],
    });

    const request = { kind: 'TRANSFER', reason: '  Nos mudamos de barrio  ' };
    await post('/me/exit-requests', auth, request).expect(400);
    const withGuardian = { ...request, guardian: GUARDIAN };
    const created = await post('/me/exit-requests', auth, withGuardian).expect(201);
    expect(created.body).toMatchObject({ status: 'PENDING', reason: 'Nos mudamos de barrio' });

    // Una sola abierta a la vez.
    const repeated = await post('/me/exit-requests', auth, withGuardian).expect(409);
    expect(repeated.body.code).toBe(ErrorCode.EXIT_REQUEST_ALREADY_OPEN);
    expect((await get('/me/exit-requests', auth)).body.canRequest).toBe(false);

    // El admin la ve de primera, con el acudiente, y recibe el aviso en la página.
    const list = await get('/exit-requests?status=PENDING', adminA).expect(200);
    expect(list.body.items[0]).toMatchObject({
      id: created.body.id,
      student: { id: student.id },
      guardian: GUARDIAN,
    });
    const notices = await get('/notifications', adminA).expect(200);
    expect(notices.body.items[0]).toMatchObject({ type: 'EXIT_REQUEST' });

    // Rechazar exige una respuesta escrita.
    await post(`/exit-requests/${created.body.id}/reject`, adminA, { note: ' ' }).expect(400);
    const note = 'Falta el paz y salvo de biblioteca';
    await post(`/exit-requests/${created.body.id}/reject`, adminA, { note }).expect(204);
    const again = await post(`/exit-requests/${created.body.id}/accept`, adminA).expect(409);
    expect(again.body.code).toBe(ErrorCode.EXIT_REQUEST_NOT_PENDING);
    const mine = await get('/me/exit-requests', auth).expect(200);
    expect(mine.body).toMatchObject({
      canRequest: true,
      items: [{ status: 'REJECTED', decisionNote: note }],
    });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ to: account.email, template: 'EXIT_REQUEST_REJECTED' }),
    );
    // Sigue activo: no perdió su matrícula.
    expect(await membershipsOf(account.userId)).toMatchObject([{ status: 'ACTIVE' }]);

    const second = await post('/me/exit-requests', auth, withGuardian).expect(201);
    await post(`/me/exit-requests/${second.body.id}/cancel`, auth).expect(204);
    await post(`/me/exit-requests/${second.body.id}/cancel`, auth).expect(409);
  });

  it('nadie toca las solicitudes de otro estudiante, de otro colegio ni en modo soporte', async () => {
    const owner = await enrollWithSession({ birthDate: ADULT });
    const other = await enrollWithSession({ birthDate: ADULT });
    // El mayor de edad no necesita acudiente.
    const created = await post('/me/exit-requests', owner.auth, {
      kind: 'WITHDRAWAL',
      reason: 'Cambio de ciudad',
    }).expect(201);
    const id = created.body.id as string;

    await post(`/me/exit-requests/${id}/cancel`, other.auth).expect(404);
    await post(`/exit-requests/${id}/accept`, adminB).expect(404);
    await post(`/exit-requests/${id}/reject`, adminB, { note: 'No' }).expect(404);
    await post(`/students/${owner.student.id}/withdraw`, adminB, {
      kind: 'TRANSFER',
      reason: 'x',
    }).expect(404);
    expect((await get('/exit-requests', adminB).expect(200)).body.items).toEqual([]);
    await get('/exit-requests', owner.auth).expect(403);
    await get('/exit-requests', superAdminAuth).expect(403);
    await get('/me/exit-requests', adminA).expect(403);
  });
});

describe('Traslado completo', () => {
  it('al aceptar pierde el acceso y el colegio nuevo lo matricula con el mismo usuario', async () => {
    const { input, student, account, auth } = await enrollWithSession();
    // Mientras siga activo en A, B no puede matricularlo y no sabe en cuál está.
    const blocked = await post('/students', adminB, input).expect(409);
    expect(blocked.body.message).toContain('sigue activo en otra institución');
    expect(JSON.stringify(blocked.body)).not.toContain(schoolA.name);

    const created = await post('/me/exit-requests', auth, {
      kind: 'TRANSFER',
      reason: 'Nos mudamos',
      guardian: GUARDIAN,
    }).expect(201);
    await post(`/exit-requests/${created.body.id}/accept`, adminA).expect(204);

    // En A queda inactivo con su historial, y no se puede activar a mano.
    const old = await get(`/students/${student.id}`, adminA).expect(200);
    expect(old.body).toMatchObject({ status: 'INACTIVE', withdrawnAt: expect.any(String) });
    await ctx
      .api()
      .patch(`/students/${student.id}`)
      .set('Authorization', adminA)
      .send({ status: 'ACTIVE' })
      .expect(400);
    // Pierde el acceso de inmediato, también con el token que ya tenía.
    await get('/me/student', auth).expect(403);
    // Si escribe bien su contraseña se le explica por qué; si no, el mensaje de siempre.
    const login = (password: string) =>
      ctx.api().post('/auth/login').send({ email: account.email, password }).expect(401);
    expect((await login(account.password)).body.code).toBe('ACCOUNT_WITHDRAWN');
    expect((await login('Otra-Clave-2026')).body.code).toBe('INVALID_CREDENTIALS');
    expect(
      await ctx.db.refreshToken.count({ where: { userId: account.userId, revokedAt: null } }),
    ).toBe(0);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ to: account.email, template: 'STUDENT_WITHDRAWN' }),
    );

    // Con otra fecha de nacimiento no se vincula: podría ser otra persona.
    const mismatch = await post('/students', adminB, { ...input, birthDate: '2011-01-01' });
    expect(mismatch.status).toBe(400);

    const enrolled = await enroll({ ...input, gradeCode: '10' }, adminB);
    expect(enrolled.userId).toBe(account.userId);
    expect(enrolled.student).toMatchObject({ status: 'ACTIVE', withdrawnAt: null });
    expect(await membershipsOf(account.userId)).toMatchObject([
      { tenantId: schoolA.id, status: 'DISABLED', endReason: 'TRANSFER' },
      { tenantId: schoolB.id, status: 'ACTIVE', endReason: null },
    ]);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ to: account.email, template: 'STUDENT_REENROLLED' }),
    );

    // Entra con la contraseña de siempre, pero el colegio nuevo le pide su consentimiento.
    const newAuth = await loginAs(ctx, account);
    await get('/me/student', newAuth).expect(403);
    await consent(newAuth, true);
    const profile = await get('/me/student', newAuth).expect(200);
    expect(profile.body).toMatchObject({ id: enrolled.student.id, gradeCode: '10' });
    // Los trámites del colegio anterior no se ven en el nuevo.
    expect((await get('/me/exit-requests', newAuth).expect(200)).body.items).toEqual([]);

    const actions = await ctx.db.auditLog.findMany({
      where: { entityId: { in: [student.id, enrolled.student.id, created.body.id as string] } },
      select: { action: true, metadata: true },
    });
    expect(actions.map(({ action }) => action)).toEqual(
      expect.arrayContaining(['EXIT_REQUEST_CREATED', 'STUDENT_WITHDRAWN', 'STUDENT_REENROLLED']),
    );
    expect(JSON.stringify(actions)).not.toContain('Nos mudamos');
  });
});

describe('Retiro directo del colegio', () => {
  it('retira a quien nunca activó la cuenta y vuelve a la misma fila si regresa', async () => {
    const input = newStudent();
    const { student, userId } = await enroll(input);
    const withdraw = () =>
      post(`/students/${student.id}/withdraw`, adminA, {
        kind: 'WITHDRAWAL',
        reason: 'La familia vino al colegio',
      });
    await withdraw().expect(204);
    const twice = await withdraw().expect(409);
    expect(twice.body.code).toBe(ErrorCode.STUDENT_NOT_WITHDRAWABLE);
    expect(await membershipsOf(userId)).toMatchObject([{ endReason: 'WITHDRAWN' }]);
    expect(await ctx.db.oneTimeToken.count({ where: { userId, usedAt: null } })).toBe(0);

    // Vuelve al mismo colegio, ahora con otro correo: como no había activado, sí se cambia.
    const email = `nuevo-${randomUUID().slice(0, 8)}@example.test`;
    const back = await enroll({ ...input, email });
    expect(back.student.id).toBe(student.id);
    expect(back.userId).toBe(userId);
    expect(await ctx.db.user.findUniqueOrThrow({ where: { id: userId } })).toMatchObject({
      email,
      status: 'PENDING_ACTIVATION',
    });
    expect(await ctx.db.oneTimeToken.count({ where: { userId, usedAt: null } })).toBe(1);
    const history = await get(`/students/${student.id}/history`, adminA).expect(200);
    const fields = (history.body.items as { field: string }[]).map(({ field }) => field);
    expect(fields.filter((field) => field === 'status')).toHaveLength(2);
  });

  it('no retira a un egresado ni a quien tiene una solicitud sin responder', async () => {
    const reason = { kind: 'TRANSFER', reason: 'Prueba' };
    const alumni = await enroll(newStudent());
    await ctx.tenants
      .forSchema(schoolA.schemaName)
      .student.update({ where: { id: alumni.student.id }, data: { status: 'ALUMNI' } });
    await post(`/students/${alumni.student.id}/withdraw`, adminA, reason).expect(409);

    const { auth, student } = await enrollWithSession({ birthDate: ADULT });
    await post('/me/exit-requests', auth, reason).expect(201);
    const pending = await post(`/students/${student.id}/withdraw`, adminA, reason).expect(409);
    expect(pending.body.code).toBe(ErrorCode.EXIT_REQUEST_ALREADY_OPEN);
  });

  it('si dos colegios lo matriculan a la vez, solo uno lo logra', async () => {
    const input = newStudent();
    const { student, userId } = await enroll(input);
    await post(`/students/${student.id}/withdraw`, adminA, {
      kind: 'TRANSFER',
      reason: 'Prueba',
    }).expect(204);
    const results = await Promise.all([
      post('/students', adminA, input),
      post('/students', adminB, input),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
    const active = (await membershipsOf(userId)).filter(({ status }) => status === 'ACTIVE');
    expect(active).toHaveLength(1);
  });
});

describe('Carga masiva con un estudiante retirado', () => {
  it('lo matricula con su misma cuenta junto a los nuevos', async () => {
    const { input, student, account } = await enrollWithSession();
    await post(`/students/${student.id}/withdraw`, adminA, {
      kind: 'TRANSFER',
      reason: 'Prueba',
    }).expect(204);
    const rows = [input, newStudent()];
    const batch = await upload(rows);
    expect(batch).toMatchObject({ status: 'VALID', newCount: 2, updateCount: 0 });

    const confirmed = await post(`/imports/${batch.id}/confirm`, adminB).expect(200);
    expect(confirmed.body).toMatchObject({ status: 'IMPORTED', importedCount: 2 });
    const profile = await ctx.db.studentProfile.findUniqueOrThrow({
      where: { documentNumber: input.documentNumber },
    });
    expect(profile).toMatchObject({ tenantId: schoolB.id, userId: account.userId });
    await loginAs(ctx, account);
  });

  /** Sube al colegio B un CSV con la plantilla oficial. */
  async function upload(students: CreateStudentRequest[]) {
    const csv = buildImportCsv(
      students.map((student) =>
        validImportRow(student.documentNumber, student.email, {
          documentType: student.documentTypeCode,
          birthDate: student.birthDate,
          locality: place.localityName,
          neighborhood: place.name,
        }),
      ),
    );
    const { body } = await ctx
      .api()
      .post('/imports')
      .set('Authorization', adminB)
      .attach('file', csv, 'estudiantes.csv')
      .expect(201);
    return body as { id: string; status: string; newCount: number; updateCount: number };
  }
});
