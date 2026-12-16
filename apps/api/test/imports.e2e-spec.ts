import { randomInt, randomUUID } from 'node:crypto';
import { Role, type ImportBatchDetail } from '@nexoedu/shared';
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

describe('GET /imports, /imports/:id y errors.csv', () => {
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
      .get(`/imports/${randomUUID()}/errors.csv`)
      .set('Authorization', adminAuth)
      .expect(404);
    await ctx.api().get('/imports/no-es-un-uuid').set('Authorization', adminAuth).expect(400);
  });

  it('errors.csv trae los encabezados, el BOM y escapa las celdas que empiezan con =', async () => {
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

    const response = await ctx
      .api()
      .get(`/imports/${uploaded.id}/errors.csv`)
      .set('Authorization', adminAuth)
      .expect(200);

    expect(response.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(response.headers['content-disposition']).toBe(
      `attachment; filename="errores-carga-${uploaded.id.slice(0, 8)}.csv"`,
    );
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.text.startsWith('\uFEFFfila,columna,codigo,mensaje\r\n')).toBe(true);
    expect(response.text).toContain('2,grado,NOT_IN_CATALOG,');
    expect(response.text).toContain(
      `9,nombres,INVALID_FORMAT,"'=HYPERLINK(""http://example.test"")"`,
    );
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
