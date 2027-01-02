import { randomInt, randomUUID } from 'node:crypto';
import type { Response } from 'superagent';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PasswordHasher } from '../src/core/auth/password-hasher';
import { StorageService } from '../src/infrastructure/storage/storage.service';
import { DocumentPurgeService } from '../src/modules/campaigns/document-purge.service';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';
import { cleanUp } from './helpers/db';
import {
  createSchoolWithAdmin,
  createSuperAdmin,
  loginAs,
  type TestAccount,
  type TestSchool,
} from './helpers/fixtures';

/** Documento de una campaña de la institución (HU-114), por HTTP y con archivos reales. */
let ctx: TestApp;
let superAdmin: TestAccount;
let superToken: string;
let school: TestSchool;
let other: TestSchool;
let admin: string;
let otherAdmin: string;
let student: Student;
let classmate: Student;
let photo: Buffer;

type Student = { token: string; userId: string; id: string };

const DAY = 86_400_000;
const at = (days: number) => new Date(Date.now() + days * DAY);
const PDF = Buffer.from('%PDF-1.4\n% formato de prueba\n%%EOF');
const FIELDS = { name: 'Autorización del acudiente', mustReturn: 'true', instructions: 'Firma.' };

const api = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, token: string) =>
  ctx.api()[method](path).set('Authorization', token);

/** supertest solo junta los bytes de un archivo si se le dice cómo. */
const bytes = (path: string, token: string) =>
  api('get', path, token)
    .buffer(true)
    .parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });

const putDocument = (id: string, token: string, file: Buffer | null = PDF, fields = {}) => {
  const request = api('put', `/campaigns/${id}/document`, token).field({ ...FIELDS, ...fields });
  return file ? request.attach('file', file, 'formato.pdf') : request;
};
const mine = (id: string) => `/me/campaigns/INSTITUTIONAL/${id}/document`;
const submit = (id: string, token: string, file: Buffer) =>
  api('put', `${mine(id)}/submission`, token).attach('file', file, 'firmado');

async function createActiveStudent(target: TestSchool): Promise<Student> {
  const password = `Prueba-${randomUUID()}`;
  const email = `documentos-${randomUUID().slice(0, 8)}@example.test`;
  const account = await ctx.db.user.create({
    data: {
      email,
      status: 'ACTIVE',
      passwordHash: await ctx.app.get(PasswordHasher).hash(password),
      memberships: { create: { tenantId: target.id, role: 'STUDENT' } },
    },
  });
  const neighborhood = await ctx.db.neighborhood.findFirstOrThrow({ where: { isActive: true } });
  const { id } = await ctx.tenants.forSchema(target.schemaName).student.create({
    data: {
      userId: account.id,
      documentTypeCode: 'CC',
      documentNumber: String(randomInt(1_000_000_000, 9_999_999_999)),
      firstNames: 'Estudiante',
      lastNames: 'Documentos',
      birthDate: new Date('2005-05-10'),
      genderCode: 'F',
      email,
      localityId: neighborhood.localityId,
      neighborhoodId: neighborhood.id,
      gradeCode: '11',
    },
  });
  const token = await loginAs(ctx, { userId: account.id, email, password });
  await api('post', '/consents', token).send({ givenBy: 'STUDENT' }).expect(201);
  return { token, userId: account.id, id };
}

const campaigns = () => ctx.tenants.forSchema(school.schemaName).campaign;

/** Campaña publicada que empezó ayer: la API no deja crearla en el pasado. */
async function publish(): Promise<string> {
  const { body } = await api('post', '/campaigns', admin)
    .send({
      title: 'Salida e2e',
      description: 'Campaña de prueba.',
      startsAt: at(1).toISOString(),
      endsAt: at(5).toISOString(),
      status: 'ACTIVE',
      fieldsToUpdate: ['phone'],
      emailMessage: 'Gracias.',
    })
    .expect(201);
  await campaigns().update({ where: { id: body.id }, data: { startsAt: at(-1) } });
  return body.id as string;
}

const code = (response: Response) => (response.body as { code: string }).code;

beforeAll(async () => {
  // La suite sube más de 10 archivos por minuto, que es el límite normal.
  vi.stubEnv('THROTTLE_SENSITIVE_PER_MINUTE', '100');
  ctx = await createTestApp();
  superAdmin = await createSuperAdmin(ctx);
  superToken = await loginAs(ctx, superAdmin);
  school = await createSchoolWithAdmin(ctx, superToken, 'DOA');
  other = await createSchoolWithAdmin(ctx, superToken, 'DOB');
  admin = await loginAs(ctx, school.admin);
  otherAdmin = await loginAs(ctx, other.admin);
  student = await createActiveStudent(school);
  classmate = await createActiveStudent(school);
  photo = await sharp({ create: { width: 30, height: 30, channels: 3, background: 'white' } })
    .jpeg()
    .toBuffer();
}, 120_000);

afterAll(async () => {
  try {
    if (ctx) await cleanUp(ctx, [school?.id, other?.id].filter(Boolean), [superAdmin?.userId]);
  } finally {
    vi.unstubAllEnvs();
    await closeTestApp(ctx);
  }
});

describe('Documento que se devuelve', () => {
  let id: string;
  const submissions = () => `/campaigns/${id}/document/submissions`;
  const review = (body: object, token = admin) =>
    api('post', `${submissions()}/${student.id}/review`, token).send(body);

  it('la institución lo pone y lo edita sin volver a subirlo', async () => {
    id = await publish();
    expect(code(await putDocument(id, admin, null).expect(400))).toBe('VALIDATION_FAILED');
    expect(code(await putDocument(id, admin, photo).expect(400))).toBe('FILE_TYPE_NOT_ALLOWED');
    const big = Buffer.concat([PDF, Buffer.alloc(5 * 1024 * 1024)]);
    expect(code(await putDocument(id, admin, big).expect(413))).toBe('FILE_TOO_LARGE');

    await putDocument(id, admin).expect(200);
    const edited = await putDocument(id, admin, null, { name: 'Permiso' }).expect(200);
    expect(edited.body.document).toEqual({
      name: 'Permiso',
      instructions: 'Firma.',
      mustReturn: true,
      dueDate: null,
    });
    expect((await bytes(`/campaigns/${id}/document/file`, admin).expect(200)).body).toEqual(PDF);
  });

  it('solo el inscrito lo descarga', async () => {
    await api('get', `${mine(id)}/file`, student.token).expect(404);
    await api('post', `/me/campaigns/INSTITUTIONAL/${id}/enroll`, student.token).expect(200);
    const file = await bytes(`${mine(id)}/file`, student.token).expect(200);
    expect(file.body).toEqual(PDF);
    expect(file.headers['content-disposition']).toMatch(/^attachment/);
    expect(file.headers['cache-control']).toContain('no-store');
    await api('get', `${mine(id)}/file`, classmate.token).expect(404);
    await submit(id, classmate.token, PDF).expect(404);
  });

  it('el estudiante lo sube, la institución lo devuelve y luego lo aprueba', async () => {
    const before = await api('get', submissions(), admin).expect(200);
    expect(before.body).toMatchObject({ pending: 1, inReview: 0 });

    const sent = await submit(id, student.token, photo).expect(200);
    expect(sent.body).toMatchObject({ status: 'IN_REVIEW', canSubmit: false, hasFile: true });
    expect(code(await submit(id, student.token, photo).expect(409))).toBe(
      'CAMPAIGN_DOCUMENT_CONFLICT',
    );

    const list = await api('get', `${submissions()}?status=IN_REVIEW`, admin).expect(200);
    expect(list.body.students.items).toEqual([
      expect.objectContaining({ studentId: student.id, fileKind: 'IMAGE', status: 'IN_REVIEW' }),
    ]);
    const opened = await bytes(`${submissions()}/${student.id}/file`, admin).expect(200);
    expect(opened.headers['content-type']).toBe('image/webp');
    expect(
      await ctx.db.auditLog.count({ where: { action: 'CAMPAIGN_DOCUMENT_VIEWED', entityId: id } }),
    ).toBe(1);

    await review({ status: 'RETURNED' }).expect(400);
    await review({ status: 'RETURNED', reason: 'No se ve la firma.' }).expect(204);
    const [enrollment] = (await api('get', '/me/campaigns/enrollments', student.token).expect(200))
      .body;
    expect(enrollment.document).toMatchObject({
      status: 'RETURNED',
      returnReason: 'No se ve la firma.',
      canSubmit: true,
    });
    const notice = await ctx.db.notification.findFirst({
      where: { userId: student.userId, title: { startsWith: 'Te devolvieron' } },
    });
    expect(notice?.link).toBe(`/student/campaigns/enrollments/INSTITUTIONAL/${id}`);

    await submit(id, student.token, PDF).expect(200);
    await review({ status: 'APPROVED' }).expect(204);
    expect(code(await review({ status: 'APPROVED' }).expect(409))).toBe(
      'CAMPAIGN_DOCUMENT_CONFLICT',
    );
    await submit(id, student.token, PDF).expect(409);
  });

  it('con envíos no se cambia el archivo ni se quita', async () => {
    await putDocument(id, admin).expect(409);
    await api('delete', `/campaigns/${id}/document`, admin).expect(409);
    await putDocument(id, admin, null, { instructions: 'Ya casi.' }).expect(200);
  });

  it('ni otra institución, ni un estudiante, ni el superadmin en soporte lo ven', async () => {
    const file = `${submissions()}/${student.id}/file`;
    await api('get', file, otherAdmin).expect(404);
    await api('get', submissions(), otherAdmin).expect(404);
    await putDocument(id, otherAdmin).expect(404);
    await review({ status: 'RETURNED', reason: 'x' }, otherAdmin).expect(404);
    await api('get', file, student.token).expect(403);
    await api('get', file, superToken).set('X-Tenant-Id', school.id).expect(403);
  });

  it('a los 90 días se borra el archivo y queda quién lo aprobó', async () => {
    const table = ctx.tenants.forSchema(school.schemaName).campaignDocumentSubmission;
    const row = await table.findFirstOrThrow({ where: { campaignId: id } });
    const purge = ctx.app.get(DocumentPurgeService);
    await purge.run();
    expect((await table.findUniqueOrThrow({ where: { id: row.id } })).fileKey).toBe(row.fileKey);

    await campaigns().update({ where: { id }, data: { startsAt: at(-120), endsAt: at(-91) } });
    await purge.run();
    expect(await ctx.app.get(StorageService).read(row.fileKey!)).toBeNull();
    expect(await table.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({
      fileKey: null,
      status: 'APPROVED',
      reviewedByUserId: school.admin.userId,
    });
    await api('get', `${mine(id)}/submission/file`, student.token).expect(404);
    // El formato en blanco de la institución no se borra.
    await api('get', `/campaigns/${id}/document/file`, admin).expect(200);
  });
});

describe('Otros casos', () => {
  it('un documento que solo se descarga no se puede subir, y se puede quitar', async () => {
    const id = await publish();
    await putDocument(id, admin, PDF, { mustReturn: 'false', dueDate: '2027-01-30' }).expect(200);
    await api('post', `/me/campaigns/INSTITUTIONAL/${id}/enroll`, student.token).expect(200);
    await submit(id, student.token, PDF).expect(409);
    await api('delete', `/campaigns/${id}/document`, admin).expect(204);
    await api('get', `${mine(id)}/file`, student.token).expect(404);
  });

  it('pasada la fecha límite ya no recibe el primer envío', async () => {
    const id = await publish();
    await putDocument(id, admin, PDF, { dueDate: '2020-01-01' }).expect(200);
    await api('post', `/me/campaigns/INSTITUTIONAL/${id}/enroll`, student.token).expect(200);
    await submit(id, student.token, PDF).expect(409);
  });

  it('Graduados no lleva documento', async () => {
    const graduates = await campaigns().findFirstOrThrow({ where: { isSystemCampaign: true } });
    expect(code(await putDocument(graduates.id, admin).expect(409))).toBe('SYSTEM_CAMPAIGN_LOCKED');
  });
});
