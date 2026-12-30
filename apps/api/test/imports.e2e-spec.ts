import { randomInt, randomUUID } from 'node:crypto';
import { Role, type CreateStudentRequest, type ImportBatchDetail } from '@nexoedu/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TokenService } from '../src/core/auth/token.service';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';
import {
  createSchoolWithAdmin,
  createStudent,
  createSuperAdmin,
  loginAs,
  type TestSchool,
} from './helpers/fixtures';
import { cleanUp } from './helpers/db';
import { asBinary, readRows } from './helpers/xlsx';
import { buildFakeXlsx, buildImportCsv, validImportRow } from './fixtures/imports/import-files';

/**
 * Carga masiva contra Postgres real: la plantilla (HU-36) y la subida con
 * validación previa (HU-37). Solo el admin del colegio puede usarla.
 */

let ctx: TestApp;
let school: TestSchool;
let otherSchool: TestSchool;
let adminAuth: string;
let superAdminId: string;
/** Estudiante que ya existe en `school`, con su identidad en `public`. */
let existing: { documentNumber: string; email: string };
/** Estudiante de `otherSchool`: su documento no se puede cargar en `school`. */
let foreign: { documentNumber: string; email: string };

/** Número de documento ficticio y único para cada prueba. */
const newDocument = () => `PR${randomInt(10_000_000, 99_999_999)}${randomInt(100, 999)}`;
const newEmail = () => `carga-${randomUUID().slice(0, 8)}@example.test`;

/**
 * Registra en `public` la identidad de un estudiante que `createStudent` solo
 * dejó en el schema del colegio, como hace el alta real.
 */
async function registerIdentity(target: TestSchool, studentId: string) {
  const student = await ctx.tenants
    .forSchema(target.schemaName)
    .student.findUniqueOrThrow({ where: { id: studentId } });
  const { documentNumber, documentTypeCode, email, userId } = student;
  await ctx.db.user.create({
    data: {
      id: userId,
      email,
      memberships: { create: { tenantId: target.id, role: 'STUDENT' } },
      studentProfile: {
        create: { documentNumber, documentTypeCode, tenantId: target.id, studentId },
      },
    },
  });
  return { documentNumber, email };
}

/** Sube un archivo a `POST /imports` como admin del colegio. */
const upload = (file: Buffer, name = 'estudiantes.csv', auth = adminAuth) =>
  ctx.api().post('/imports').set('Authorization', auth).attach('file', file, name);

/** Cuántas filas guardadas tiene un lote en el schema del colegio. */
const savedRows = (batchId: string) =>
  ctx.tenants.forSchema(school.schemaName).importRow.count({ where: { batchId } });

beforeAll(async () => {
  // Cada prueba sube archivos y el límite normal es de 10 por minuto.
  vi.stubEnv('THROTTLE_SENSITIVE_PER_MINUTE', '1000');
  ctx = await createTestApp();
  const superAccount = await createSuperAdmin(ctx);
  superAdminId = superAccount.userId;
  const superAdmin = await loginAs(ctx, superAccount);
  [school, otherSchool] = await Promise.all([
    createSchoolWithAdmin(ctx, superAdmin, 'Imports'),
    createSchoolWithAdmin(ctx, superAdmin, 'ImportsB'),
  ]);
  adminAuth = await loginAs(ctx, school.admin);
  existing = await registerIdentity(school, await createStudent(ctx, school));
  foreign = await registerIdentity(otherSchool, await createStudent(ctx, otherSchool));
}, 120_000);

afterAll(async () => {
  try {
    if (ctx && school) {
      await cleanUp(ctx, [school.id, otherSchool?.id].filter(Boolean), [superAdminId]);
    }
  } finally {
    await closeTestApp(ctx);
  }
}, 60_000);

describe('GET /imports/template', () => {
  it('entrega el xlsx por defecto al admin del colegio', async () => {
    const response = await ctx
      .api()
      .get('/imports/template')
      .set('Authorization', adminAuth)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(response.headers['content-disposition']).toBe(
      'attachment; filename="plantilla-estudiantes.xlsx"',
    );
    expect((response.body as Buffer).subarray(0, 2).toString()).toBe('PK');
  });

  it('entrega el csv con los encabezados', async () => {
    const response = await ctx
      .api()
      .get('/imports/template?format=csv')
      .set('Authorization', adminAuth);
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.headers['content-disposition']).toBe(
      'attachment; filename="plantilla-estudiantes.csv"',
    );
    expect(response.text).toContain('tipo_documento,numero_documento,nombres');
  });

  it('rechaza un formato desconocido con 400', async () => {
    const response = await ctx
      .api()
      .get('/imports/template?format=pdf')
      .set('Authorization', adminAuth);
    expect(response.status).toBe(400);
  });

  it('rechaza a un estudiante del colegio con 403', async () => {
    const student = {
      id: randomUUID(),
      email: '',
      role: Role.STUDENT,
      tenantId: school.id,
      tenantName: school.name,
      mustConsent: false,
    };
    const token = ctx.app.get(TokenService).signAccessToken(student, randomUUID());
    const response = await ctx
      .api()
      .get('/imports/template')
      .set('Authorization', `Bearer ${token}`);
    expect(response.status).toBe(403);
  });

  it('responde 401 sin sesión', async () => {
    const response = await ctx.api().get('/imports/template');
    expect(response.status).toBe(401);
  });
});

describe('POST /imports', () => {
  it('un csv válido deja un lote VALID con sus filas guardadas', async () => {
    const rows = [1, 2, 3].map(() => validImportRow(newDocument(), newEmail()));
    const response = await upload(buildImportCsv(rows)).expect(201);
    const batch = response.body as ImportBatchDetail;

    expect(batch).toMatchObject({
      fileName: 'estudiantes.csv',
      status: 'VALID',
      totalRows: 3,
      errorCount: 0,
      newCount: 3,
      updateCount: 0,
      importedCount: 0,
      invitationsPending: null,
      uploadedByUserId: school.admin.userId,
      errors: [],
    });
    expect(Number.isNaN(Date.parse(batch.createdAt))).toBe(false);
    expect(batch.finishedAt).not.toBeNull();
    expect(await savedRows(batch.id)).toBe(3);

    const saved = await ctx.tenants
      .forSchema(school.schemaName)
      .importRow.findMany({ where: { batchId: batch.id }, orderBy: { rowNumber: 'asc' } });
    expect(saved.map((row) => [row.rowNumber, row.action])).toEqual([
      [2, 'CREATE'],
      [3, 'CREATE'],
      [4, 'CREATE'],
    ]);
    expect(saved[0].data).toMatchObject({ documentTypeCode: 'TI', gradeCode: '11' });
    expect(saved[0].data).not.toHaveProperty('invalidReadyToGraduate');
  });

  it('un archivo con errores deja un lote INVALID con sus errores y 0 filas', async () => {
    const rows = [
      validImportRow(newDocument(), newEmail()),
      validImportRow(newDocument(), newEmail(), { grade: '99', birthDate: '03/05/2010' }),
    ];
    const response = await upload(buildImportCsv(rows)).expect(201);
    const batch = response.body as ImportBatchDetail;

    expect(batch).toMatchObject({
      status: 'INVALID',
      totalRows: 2,
      newCount: 0,
      updateCount: 0,
    });
    expect(batch.errorCount).toBe(2);
    expect(batch.errors.map((e) => [e.rowNumber, e.column, e.code])).toEqual([
      [3, 'fecha_nacimiento', 'INVALID_FORMAT'],
      [3, 'grado', 'NOT_IN_CATALOG'],
    ]);
    expect(await savedRows(batch.id)).toBe(0);
  });

  it('detecta documentos y correos repetidos dentro del archivo', async () => {
    const document = newDocument();
    const email = newEmail();
    const rows = [
      validImportRow(document, email),
      validImportRow(document, newEmail()),
      validImportRow(newDocument(), email),
    ];
    const batch = (await upload(buildImportCsv(rows)).expect(201)).body as ImportBatchDetail;

    expect(batch.status).toBe('INVALID');
    expect(batch.errors.map((e) => [e.rowNumber, e.column, e.code])).toEqual([
      [3, 'numero_documento', 'DUPLICATE_IN_FILE'],
      [4, 'correo', 'DUPLICATE_IN_FILE'],
    ]);
    expect(await savedRows(batch.id)).toBe(0);
  });

  it('un documento que ya existe en ESTE colegio se marca UPDATE, no es error', async () => {
    const rows = [
      validImportRow(newDocument(), newEmail()),
      // Conserva su propio correo: no es un correo ocupado por otra cuenta.
      validImportRow(existing.documentNumber, existing.email, { firstNames: 'Prueba Editada' }),
    ];
    const batch = (await upload(buildImportCsv(rows)).expect(201)).body as ImportBatchDetail;

    expect(batch).toMatchObject({ status: 'VALID', newCount: 1, updateCount: 1 });
    const saved = await ctx.tenants
      .forSchema(school.schemaName)
      .importRow.findMany({ where: { batchId: batch.id }, orderBy: { rowNumber: 'asc' } });
    expect(saved.map((row) => row.action)).toEqual(['CREATE', 'UPDATE']);
  });

  it('un documento de otro colegio es error DOCUMENT_IN_OTHER_SCHOOL', async () => {
    const rows = [validImportRow(foreign.documentNumber, newEmail())];
    const batch = (await upload(buildImportCsv(rows)).expect(201)).body as ImportBatchDetail;

    expect(batch.status).toBe('INVALID');
    expect(batch.errors).toEqual([
      expect.objectContaining({
        rowNumber: 2,
        column: 'numero_documento',
        code: 'DOCUMENT_IN_OTHER_SCHOOL',
      }),
    ]);
    expect(await savedRows(batch.id)).toBe(0);
  });

  it('un correo que ya usa otra cuenta es error EMAIL_TAKEN', async () => {
    const rows = [validImportRow(newDocument(), foreign.email)];
    const batch = (await upload(buildImportCsv(rows)).expect(201)).body as ImportBatchDetail;
    expect(batch.errors.map((e) => e.code)).toEqual(['EMAIL_TAKEN']);
  });

  it('rechaza más filas que IMPORT_MAX_ROWS con 400 IMPORT_TOO_MANY_ROWS', async () => {
    vi.stubEnv('IMPORT_MAX_ROWS', '2');
    try {
      const rows = [1, 2, 3].map(() => validImportRow(newDocument(), newEmail()));
      const response = await upload(buildImportCsv(rows)).expect(400);
      expect(response.body.code).toBe('IMPORT_TOO_MANY_ROWS');
    } finally {
      vi.unstubAllEnvs();
      // unstubAllEnvs también quita el límite de la suite: lo ponemos de nuevo.
      vi.stubEnv('THROTTLE_SENSITIVE_PER_MINUTE', '1000');
    }
  });

  it('rechaza un .xlsx falso (es solo texto) con 400 FILE_TYPE_NOT_ALLOWED', async () => {
    const response = await upload(buildFakeXlsx(), 'estudiantes.xlsx').expect(400);
    expect(response.body.code).toBe('FILE_TYPE_NOT_ALLOWED');
  });

  it('rechaza encabezados que no son los de la plantilla con 400 IMPORT_INVALID_TEMPLATE', async () => {
    const response = await upload(Buffer.from('nombre,documento\nAna,123\n')).expect(400);
    expect(response.body.code).toBe('IMPORT_INVALID_TEMPLATE');
    expect(response.body.details.length).toBeGreaterThan(0);
  });

  it('rechaza un archivo sin estudiantes con 400 VALIDATION_FAILED', async () => {
    const response = await upload(buildImportCsv([])).expect(400);
    expect(response.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      message: 'El archivo no tiene estudiantes.',
    });
  });

  it('rechaza un archivo más grande que IMPORT_MAX_FILE_MB con 413 IMPORT_FILE_TOO_LARGE', async () => {
    const big = Buffer.alloc(5 * 1024 * 1024 + 1024, 'a');
    const response = await upload(big).expect(413);
    expect(response.body).toMatchObject({ statusCode: 413, code: 'IMPORT_FILE_TOO_LARGE' });
  });

  it('sin archivo responde 400 VALIDATION_FAILED', async () => {
    const response = await ctx.api().post('/imports').set('Authorization', adminAuth).expect(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
  });

  it('rechaza a un estudiante con 403 y sin sesión con 401', async () => {
    const student = {
      id: randomUUID(),
      email: '',
      role: Role.STUDENT,
      tenantId: school.id,
      tenantName: school.name,
      mustConsent: false,
    };
    const token = ctx.app.get(TokenService).signAccessToken(student, randomUUID());
    const file = buildImportCsv([validImportRow(newDocument(), newEmail())]);
    await upload(file, 'estudiantes.csv', `Bearer ${token}`).expect(403);
    await ctx.api().post('/imports').attach('file', file, 'estudiantes.csv').expect(401);
  });
});

describe('GET /imports, /imports/:id y errors.xlsx', () => {
  it('lista el lote subido, el más reciente primero, con paginación', async () => {
    const first = (await upload(buildImportCsv([validImportRow(newDocument(), newEmail())])))
      .body as ImportBatchDetail;
    const second = (await upload(buildImportCsv([validImportRow(newDocument(), newEmail())])))
      .body as ImportBatchDetail;

    const list = await ctx.api().get('/imports').set('Authorization', adminAuth).expect(200);
    const ids = list.body.items.map((item: { id: string }) => item.id);
    expect(ids.indexOf(second.id)).toBeLessThan(ids.indexOf(first.id));
    expect(list.body.items[0]).not.toHaveProperty('errors');
    expect(list.body).toMatchObject({ page: 1, pageSize: 20 });

    const page = await ctx
      .api()
      .get('/imports?page=1&pageSize=1')
      .set('Authorization', adminAuth)
      .expect(200);
    expect(page.body.items).toHaveLength(1);
    expect(page.body.items[0].id).toBe(second.id);
    expect(page.body.total).toBe(list.body.total);
  });

  it('busca por nombre de archivo, filtra por estado y ordena el historial', async () => {
    // Un prefijo propio de esta prueba, para no mezclarse con los lotes de las demás.
    const tag = `orden-${randomUUID().slice(0, 6)}`;
    const valid = (
      await upload(
        buildImportCsv([validImportRow(newDocument(), newEmail())]),
        `${tag}-b.csv`,
      ).expect(201)
    ).body as ImportBatchDetail;
    const invalid = (
      await upload(
        buildImportCsv([validImportRow(newDocument(), newEmail(), { gender: 'Z' })]),
        `${tag}-a.csv`,
      ).expect(201)
    ).body as ImportBatchDetail;

    const list = (query: string) =>
      ctx.api().get(`/imports?${query}`).set('Authorization', adminAuth).expect(200);
    const ids = (body: { items: { id: string }[] }) => body.items.map((item) => item.id);

    // Sin distinguir mayúsculas.
    const found = await list(`search=${tag.toUpperCase()}`);
    expect(found.body.total).toBe(2);
    expect(ids(found.body)).toEqual([invalid.id, valid.id]);

    const onlyValid = await list(`search=${tag}&status=VALID`);
    expect(ids(onlyValid.body)).toEqual([valid.id]);

    const byName = await list(`search=${tag}&sort=fileName`);
    expect(ids(byName.body)).toEqual([invalid.id, valid.id]);
    const byNameDesc = await list(`search=${tag}&sort=-fileName`);
    expect(ids(byNameDesc.body)).toEqual([valid.id, invalid.id]);

    expect(found.body.items[0]).toMatchObject({
      uploadedByEmail: school.admin.email,
      validatedAt: invalid.createdAt,
      invitationsSent: null,
      invitationsSentAt: null,
    });
  });

  it('rechaza un orden o un estado que no existen con 400', async () => {
    for (const query of ['sort=nombre', 'sort=-uploadedByUserId', 'status=BORRADO']) {
      await ctx.api().get(`/imports?${query}`).set('Authorization', adminAuth).expect(400);
    }
  });

  it('el detalle de un lote VALID trae quién lo subió y el pronóstico de invitaciones', async () => {
    const uploaded = (
      await upload(
        buildImportCsv([1, 2].map(() => validImportRow(newDocument(), newEmail()))),
      ).expect(201)
    ).body as ImportBatchDetail;

    const response = await ctx
      .api()
      .get(`/imports/${uploaded.id}`)
      .set('Authorization', adminAuth)
      .expect(200);
    expect(response.body).toMatchObject({
      status: 'VALID',
      uploadedByEmail: school.admin.email,
      // Las pruebas corren sin Redis: sin límite diario, todas salen hoy.
      invitationsForecast: { today: 2, later: 0 },
    });
  });

  it('GET /imports/:id devuelve el lote con sus errores', async () => {
    const uploaded = (
      await upload(
        buildImportCsv([validImportRow(newDocument(), newEmail(), { gender: 'Z' })]),
      ).expect(201)
    ).body as ImportBatchDetail;

    const response = await ctx
      .api()
      .get(`/imports/${uploaded.id}`)
      .set('Authorization', adminAuth)
      .expect(200);
    expect(response.body).toEqual(uploaded);
    expect(response.body.errors[0]).toMatchObject({ column: 'genero', code: 'NOT_IN_CATALOG' });
  });

  it('un lote que no existe responde 404 y un id mal escrito 400', async () => {
    const missing = await ctx
      .api()
      .get(`/imports/${randomUUID()}`)
      .set('Authorization', adminAuth)
      .expect(404);
    expect(missing.body.code).toBe('NOT_FOUND');
    await ctx
      .api()
      .get(`/imports/${randomUUID()}/errors.xlsx`)
      .set('Authorization', adminAuth)
      .expect(404);
    await ctx.api().get('/imports/no-es-un-uuid').set('Authorization', adminAuth).expect(400);
  });

  it('errors.xlsx trae los encabezados y deja como texto lo que empieza con =', async () => {
    const uploaded = (
      await upload(
        buildImportCsv([validImportRow(newDocument(), newEmail(), { grade: '99' })]),
      ).expect(201)
    ).body as ImportBatchDetail;
    // Ningún mensaje propio empieza con "=", así que metemos uno directo en la
    // base para probar el escape (inyección de fórmulas en Excel).
    await ctx.tenants.forSchema(school.schemaName).importError.create({
      data: {
        batchId: uploaded.id,
        rowNumber: 9,
        column: 'nombres',
        code: 'INVALID_FORMAT',
        message: '=HYPERLINK("http://example.test")',
      },
    });

    const response = await asBinary(
      ctx.api().get(`/imports/${uploaded.id}/errors.xlsx`).set('Authorization', adminAuth),
    ).expect(200);

    expect(response.headers['content-type']).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(response.headers['content-disposition']).toBe(
      `attachment; filename="errores-carga-${uploaded.id.slice(0, 8)}.xlsx"`,
    );
    expect(response.headers['cache-control']).toBe('no-store');
    const rows = await readRows(response);
    expect(rows[0]).toEqual(['fila', 'columna', 'codigo', 'mensaje']);
    expect(rows.map((row) => row.slice(0, 3))).toContainEqual([2, 'grado', 'NOT_IN_CATALOG']);
    expect(rows).toContainEqual([
      9,
      'nombres',
      'INVALID_FORMAT',
      '=HYPERLINK("http://example.test")',
    ]);
  });

  it('rechaza a un estudiante con 403 y sin sesión con 401', async () => {
    const student = {
      id: randomUUID(),
      email: '',
      role: Role.STUDENT,
      tenantId: school.id,
      tenantName: school.name,
      mustConsent: false,
    };
    const token = ctx.app.get(TokenService).signAccessToken(student, randomUUID());
    await ctx.api().get('/imports').set('Authorization', `Bearer ${token}`).expect(403);
    await ctx.api().get('/imports').expect(401);
  });
});

describe('POST /imports/:id/confirm', () => {
  /** Sube un archivo y devuelve el lote (se espera VALID). */
  async function uploadValid(rows: ReturnType<typeof validImportRow>[]) {
    const batch = (await upload(buildImportCsv(rows)).expect(201)).body as ImportBatchDetail;
    expect(batch.status).toBe('VALID');
    return batch;
  }

  const confirm = (batchId: string, auth = adminAuth) =>
    ctx.api().post(`/imports/${batchId}/confirm`).set('Authorization', auth);

  const tenantDb = () => ctx.tenants.forSchema(school.schemaName);

  /** Un estudiante del colegio con su identidad en public, y la fila de archivo que lo repite igual. */
  async function createExistingStudent() {
    // El apellido va como lo guardaría la API (HU-80); si no, contaría como cambio.
    const studentId = await createStudent(ctx, school, { lastNames: 'Del Colegio' });
    const identity = await registerIdentity(school, studentId);
    const student = await tenantDb().student.findUniqueOrThrow({ where: { id: studentId } });
    const neighborhood = await ctx.db.neighborhood.findUniqueOrThrow({
      where: { id: student.neighborhoodId },
      include: { locality: true },
    });
    const sameRow = validImportRow(identity.documentNumber, identity.email, {
      firstNames: student.firstNames,
      lastNames: student.lastNames,
      birthDate: student.birthDate.toISOString().slice(0, 10),
      gender: student.genderCode,
      phone: '',
      address: '',
      locality: neighborhood.locality.name,
      neighborhood: neighborhood.name,
      grade: student.gradeCode,
      group: '',
    });
    return { student, sameRow };
  }

  it('crea los estudiantes y sus identidades en public y deja el lote IMPORTED', async () => {
    const rows = [1, 2, 3].map(() => validImportRow(newDocument(), newEmail()));
    const batch = await uploadValid(rows);

    const response = await confirm(batch.id).expect(200);

    expect(response.body).toMatchObject({
      id: batch.id,
      status: 'IMPORTED',
      totalRows: 3,
      newCount: 3,
      importedCount: 3,
      unchangedCount: 0,
      invitationsPending: 0,
      invitationsSent: 3,
      invitationsFailed: 0,
      invitationsTotal: 3,
    });
    expect(response.body.finishedAt).not.toBeNull();
    expect(response.body.invitationsSentAt).not.toBeNull();
    expect(await savedRows(batch.id)).toBe(0);

    for (const row of rows) {
      const student = await tenantDb().student.findUniqueOrThrow({
        where: { documentNumber: row.documentNumber },
      });
      expect(student).toMatchObject({ email: row.email, gradeCode: '11', status: 'ACTIVE' });
      expect(student.dataUpdatedAt).not.toBeNull();
      // Las tres tablas de public quedan unidas por el mismo usuario.
      const account = await ctx.db.user.findUniqueOrThrow({
        where: { id: student.userId },
        include: { memberships: true, studentProfile: true },
      });
      expect(account.email).toBe(row.email);
      expect(account.memberships).toEqual([
        expect.objectContaining({ tenantId: school.id, role: 'STUDENT', status: 'ACTIVE' }),
      ]);
      expect(account.studentProfile).toMatchObject({
        documentNumber: row.documentNumber,
        studentId: student.id,
        tenantId: school.id,
      });
      // Cada cuenta nueva recibió su enlace de activación.
      expect(await ctx.db.oneTimeToken.count({ where: { userId: student.userId } })).toBe(1);
      expect(
        await tenantDb().importInvitation.findUniqueOrThrow({
          where: { batchId_userId: { batchId: batch.id, userId: student.userId } },
        }),
      ).toMatchObject({ status: 'SENT', attempts: 1, sentAt: expect.any(Date) });
    }

    const detail = await ctx
      .api()
      .get(`/imports/${batch.id}`)
      .set('Authorization', adminAuth)
      .expect(200);
    expect(detail.body).toMatchObject({
      invitationsTotal: 3,
      invitationsSent: 3,
      invitationsPending: 0,
      invitationsFailed: 0,
    });
    expect(
      await ctx.db.notification.findFirstOrThrow({
        where: { userId: school.admin.userId, link: `/admin/imports/${batch.id}` },
      }),
    ).toMatchObject({
      type: 'IMPORT_FINISHED',
      tenantId: school.id,
      title: 'Terminó la carga «estudiantes.csv»',
      body: 'Estudiantes creados: 3. Actualizados: 0. Sin cambios: 0.',
    });

    const audit = await ctx.db.auditLog.findFirstOrThrow({
      where: { action: 'IMPORT_CONFIRMED', entityId: batch.id },
    });
    expect(audit.metadata).toEqual({ createdCount: 3, updatedCount: 0, unchangedCount: 0 });
  });

  it('reintenta solo las invitaciones fallidas y el segundo clic no repite', async () => {
    const batch = await uploadValid([1, 2].map(() => validImportRow(newDocument(), newEmail())));
    const retry = () =>
      ctx.api().post(`/imports/${batch.id}/invitations/retry`).set('Authorization', adminAuth);

    const early = await retry().expect(409);
    expect(early.body.code).toBe('IMPORT_NOT_RETRYABLE');

    await confirm(batch.id).expect(200);
    const failed = await tenantDb().importInvitation.findFirstOrThrow({
      where: { batchId: batch.id },
    });
    await tenantDb().importInvitation.update({
      where: { id: failed.id },
      data: { status: 'FAILED', sentAt: null },
    });

    expect((await retry().expect(202)).body).toEqual({ requeued: 1 });
    expect((await retry().expect(202)).body).toEqual({ requeued: 0 });
    expect(
      await tenantDb().importInvitation.findUniqueOrThrow({ where: { id: failed.id } }),
    ).toMatchObject({ status: 'SENT', attempts: 2 });
  });

  it('confirmar dos veces responde 409 IMPORT_NOT_CONFIRMABLE y no duplica nada', async () => {
    const row = validImportRow(newDocument(), newEmail());
    const batch = await uploadValid([row]);
    await confirm(batch.id).expect(200);

    const second = await confirm(batch.id).expect(409);
    expect(second.body.code).toBe('IMPORT_NOT_CONFIRMABLE');
    expect(await tenantDb().student.count({ where: { documentNumber: row.documentNumber } })).toBe(
      1,
    );
    expect(await ctx.db.user.count({ where: { email: row.email } })).toBe(1);
  });

  it('dos confirmaciones a la vez: una gana y la otra recibe 409', async () => {
    const batch = await uploadValid([validImportRow(newDocument(), newEmail())]);
    const replies = await Promise.all([confirm(batch.id), confirm(batch.id)]);
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
  });

  it('un lote INVALID responde 409 y uno que no existe 404', async () => {
    const invalid = (
      await upload(
        buildImportCsv([validImportRow(newDocument(), newEmail(), { grade: '99' })]),
      ).expect(201)
    ).body as ImportBatchDetail;
    const response = await confirm(invalid.id).expect(409);
    expect(response.body.code).toBe('IMPORT_NOT_CONFIRMABLE');
    await confirm(randomUUID()).expect(404);
    await ctx
      .api()
      .post('/imports/no-es-un-uuid/confirm')
      .set('Authorization', adminAuth)
      .expect(400);
    await ctx.api().post(`/imports/${invalid.id}/confirm`).expect(401);
  });

  it('un documento que ya está en el colegio se actualiza, deja historial IMPORT y conserva su correo', async () => {
    const { student, sameRow } = await createExistingStudent();
    const newRow = validImportRow(newDocument(), newEmail());
    const batch = await uploadValid([
      newRow,
      // Mismos datos que el estudiante, salvo el nombre y el grado.
      { ...sameRow, firstNames: 'Nombre Editado', grade: '10' },
    ]);
    expect(batch).toMatchObject({ newCount: 1, updateCount: 1 });

    const response = await confirm(batch.id).expect(200);
    expect(response.body).toMatchObject({ status: 'IMPORTED', importedCount: 2 });

    const after = await tenantDb().student.findUniqueOrThrow({ where: { id: student.id } });
    expect(after).toMatchObject({ firstNames: 'Nombre Editado', gradeCode: '10' });
    expect(after.email).toBe(student.email);
    expect(after.dataUpdatedAt).not.toBeNull();

    const history = await tenantDb().dataChangeHistory.findMany({
      where: { studentId: student.id },
      orderBy: { field: 'asc' },
    });
    expect(history.map((h) => [h.field, h.oldValue, h.newValue, h.source])).toEqual([
      ['firstNames', student.firstNames, 'Nombre Editado', 'IMPORT'],
      ['gradeCode', '9', '10', 'IMPORT'],
    ]);
    expect(history[0].changedByUserId).toBe(school.admin.userId);

    const audit = await ctx.db.auditLog.findFirstOrThrow({
      where: { action: 'IMPORT_CONFIRMED', entityId: batch.id },
    });
    expect(audit.metadata).toEqual({ createdCount: 1, updatedCount: 1, unchangedCount: 0 });
    // El estudiante existente no recibe otra invitación.
    expect(await ctx.db.oneTimeToken.count({ where: { userId: student.userId } })).toBe(0);
  });

  it('una fila UPDATE sin cambios no toca al estudiante ni escribe historial', async () => {
    const { student, sameRow } = await createExistingStudent();
    const batch = await uploadValid([sameRow]);
    expect(batch.updateCount).toBe(1);

    // Antes de confirmar todavía no se sabe cuántas filas cambian algo.
    expect(batch.unchangedCount).toBeNull();

    const response = await confirm(batch.id).expect(200);
    expect(response.body).toMatchObject({
      status: 'IMPORTED',
      importedCount: 1,
      unchangedCount: 1,
    });
    const detail = await ctx
      .api()
      .get(`/imports/${batch.id}`)
      .set('Authorization', adminAuth)
      .expect(200);
    expect(detail.body.unchangedCount).toBe(1);

    const after = await tenantDb().student.findUniqueOrThrow({ where: { id: student.id } });
    expect(after.updatedAt).toEqual(student.updatedAt);
    expect(after.dataUpdatedAt).toEqual(student.dataUpdatedAt);
    expect(await tenantDb().dataChangeHistory.count({ where: { studentId: student.id } })).toBe(0);
    const audit = await ctx.db.auditLog.findFirstOrThrow({
      where: { action: 'IMPORT_CONFIRMED', entityId: batch.id },
    });
    expect(audit.metadata).toEqual({ createdCount: 0, updatedCount: 0, unchangedCount: 1 });
  });

  it('un documento creado entre validar y confirmar responde 409, deja el lote FAILED y no guarda nada', async () => {
    const taken = newDocument();
    const other = validImportRow(newDocument(), newEmail());
    const batch = await uploadValid([validImportRow(taken, newEmail()), other]);

    // Alguien da de alta ese documento después de que el archivo se validó.
    const barrio = await ctx.db.neighborhood.findFirstOrThrow({ where: { isActive: true } });
    const form: CreateStudentRequest = {
      documentTypeCode: 'TI',
      documentNumber: taken,
      firstNames: 'Ana',
      lastNames: 'Pérez',
      birthDate: `${new Date().getUTCFullYear() - 15}-05-10`,
      genderCode: 'F',
      email: newEmail(),
      localityId: barrio.localityId,
      neighborhoodId: barrio.id,
      gradeCode: '9',
    };
    await ctx.api().post('/students').set('Authorization', adminAuth).send(form).expect(201);

    const response = await confirm(batch.id).expect(409);
    expect(response.body.code).toBe('CONFLICT');
    expect(JSON.stringify(response.body)).not.toContain(taken);

    const saved = await ctx.api().get(`/imports/${batch.id}`).set('Authorization', adminAuth);
    expect(saved.body).toMatchObject({ status: 'FAILED', importedCount: 0 });
    expect(saved.body.finishedAt).not.toBeNull();
    // Ni el otro estudiante del lote, ni su identidad en public.
    expect(
      await tenantDb().student.count({ where: { documentNumber: other.documentNumber } }),
    ).toBe(0);
    expect(await ctx.db.user.count({ where: { email: other.email } })).toBe(0);
    expect(await savedRows(batch.id)).toBe(0);
    // Y el lote fallido no se puede confirmar de nuevo.
    const again = await confirm(batch.id).expect(409);
    expect(again.body.code).toBe('IMPORT_NOT_CONFIRMABLE');
  });

  it('rechaza a un estudiante con 403', async () => {
    const batch = await uploadValid([validImportRow(newDocument(), newEmail())]);
    const student = {
      id: randomUUID(),
      email: '',
      role: Role.STUDENT,
      tenantId: school.id,
      tenantName: school.name,
      mustConsent: false,
    };
    const token = ctx.app.get(TokenService).signAccessToken(student, randomUUID());
    await confirm(batch.id, `Bearer ${token}`).expect(403);
    expect(
      (await ctx.api().get(`/imports/${batch.id}`).set('Authorization', adminAuth)).body.status,
    ).toBe('VALID');
  });
});

describe('POST /imports/:id/retry', () => {
  const retry = (batchId: string, auth = adminAuth) =>
    ctx.api().post(`/imports/${batchId}/retry`).set('Authorization', auth);
  const detail = async (batchId: string) =>
    (await ctx.api().get(`/imports/${batchId}`).set('Authorization', adminAuth).expect(200)).body;
  const tenantDb = () => ctx.tenants.forSchema(school.schemaName);

  /** Sube un archivo válido de una fila y devuelve el lote y la fila. */
  async function uploadOne() {
    const row = validImportRow(newDocument(), newEmail());
    const file = buildImportCsv([row]);
    const batch = (await upload(file).expect(201)).body as ImportBatchDetail;
    return { batch, row, file };
  }

  /** Deja el lote como lo dejaría el worker al agotar sus intentos. */
  const breakBatch = (batchId: string, data: { fileData?: Uint8Array<ArrayBuffer> } = {}) =>
    tenantDb().importBatch.update({
      where: { id: batchId },
      data: {
        status: 'FAILED',
        failureReason: 'WORKER_ERROR',
        finishedAt: new Date(),
        progress: 40,
        ...data,
      },
    });

  it('el lote validado en línea queda con progress 100 y sin failureReason', async () => {
    const { batch } = await uploadOne();
    expect(await detail(batch.id)).toMatchObject({
      status: 'VALID',
      progress: 100,
      failureReason: null,
      stalled: false,
    });
  });

  it('un lote que falló validando se vuelve a validar y conserva su archivo hasta entonces', async () => {
    const { batch, file } = await uploadOne();
    // Como si el worker se hubiera caído antes de guardar las filas.
    await tenantDb().importRow.deleteMany({ where: { batchId: batch.id } });
    await breakBatch(batch.id, { fileData: new Uint8Array(file) });
    expect(await detail(batch.id)).toMatchObject({
      status: 'FAILED',
      failureReason: 'WORKER_ERROR',
    });

    const response = await retry(batch.id).expect(200);

    expect(response.body).toMatchObject({ status: 'VALID', progress: 100, failureReason: null });
    expect(await savedRows(batch.id)).toBe(1);
    const stored = await tenantDb().importBatch.findUniqueOrThrow({ where: { id: batch.id } });
    expect(stored.fileData).toBeNull();
    expect(
      await ctx.db.auditLog.count({ where: { action: 'IMPORT_RETRIED', entityId: batch.id } }),
    ).toBe(1);
  });

  it('un lote que falló importando se importa con sus filas guardadas', async () => {
    const { batch, row } = await uploadOne();
    await breakBatch(batch.id);

    const response = await retry(batch.id).expect(200);

    expect(response.body).toMatchObject({ status: 'IMPORTED', importedCount: 1, progress: 100 });
    expect(await tenantDb().student.count({ where: { documentNumber: row.documentNumber } })).toBe(
      1,
    );
    expect((await retry(batch.id).expect(409)).body.code).toBe('IMPORT_NOT_RETRYABLE');
  });

  it('responde 409 con el mensaje de cada caso', async () => {
    const { batch } = await uploadOne();
    const nothing = await retry(batch.id).expect(409);
    expect(nothing.body).toMatchObject({
      code: 'IMPORT_NOT_RETRYABLE',
      message: 'Esta carga no tiene nada que reintentar: todavía se está procesando o ya terminó.',
    });

    await tenantDb().importBatch.update({
      where: { id: batch.id },
      data: { status: 'FAILED', failureReason: 'CONFLICT' },
    });
    expect((await detail(batch.id)).failureReason).toBe('CONFLICT');
    const conflict = await retry(batch.id).expect(409);
    expect(conflict.body).toMatchObject({
      code: 'IMPORT_NOT_RETRYABLE',
      message:
        'Esta carga no se puede reintentar porque algunos documentos o correos se registraron después de validarla. Vuelve a subir el archivo.',
    });
  });

  it('el lote de otro colegio y uno inexistente responden 404', async () => {
    const { batch } = await uploadOne();
    await breakBatch(batch.id);
    await retry(batch.id, await loginAs(ctx, otherSchool.admin)).expect(404);
    await retry(randomUUID()).expect(404);
    await ctx.api().post(`/imports/${batch.id}/retry`).expect(401);
  });
});
