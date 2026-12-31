import { randomUUID } from 'node:crypto';
import type { StudentDetail } from '@nexoedu/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PasswordHasher } from '../src/core/auth/password-hasher';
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
 * Lista de estudiantes con búsqueda y filtros (HU-28) contra Postgres real.
 *
 * Los apellidos van sin tildes ni ñ a propósito: el orden de esas letras depende
 * del collation de cada base y no queremos que la prueba cambie entre máquinas.
 */

const DAY = 24 * 60 * 60 * 1000;

let ctx: TestApp;
let superAdmin: TestAccount;
let school: TestSchool;
let admin: string;
const ids: Record<string, string> = {};
const pendingUserIds: string[] = [];

/** Crea un estudiante y le ajusta los campos que el helper no recibe. */
async function seed(
  key: string,
  lastNames: string,
  data: {
    status?: 'ACTIVE' | 'ALUMNI' | 'INACTIVE';
    gradeCode?: string;
    dataUpdatedAt?: Date | null;
    userId?: string;
  } = {},
) {
  ids[key] = await createStudent(ctx, school, { firstNames: key, lastNames });
  await ctx.tenants.forSchema(school.schemaName).student.update({
    where: { id: ids[key] },
    data: { dataUpdatedAt: new Date(), ...data },
  });
}

beforeAll(async () => {
  ctx = await createTestApp();
  superAdmin = await createSuperAdmin(ctx);
  school = await createSchoolWithAdmin(ctx, await loginAs(ctx, superAdmin), 'Lista');

  // Una cuenta sin activar (el estado por defecto) para probar pendingActivation.
  const pending = await ctx.db.user.create({
    data: { email: `pendiente-${randomUUID()}@example.test` },
  });
  pendingUserIds.push(pending.id);
  // El filtro pendingActivation busca las cuentas del colegio por su membresía.
  await ctx.db.tenantMembership.create({
    data: { userId: pending.id, tenantId: school.id, role: 'STUDENT' },
  });

  await seed('Ana', 'Zapata', { gradeCode: '11', userId: pending.id });
  await seed('Beto', 'Alvarez');
  await seed('Carla', 'Mendoza', { dataUpdatedAt: new Date(Date.now() - 120 * DAY) });
  await seed('Dario', 'Borja', { dataUpdatedAt: null });
  await seed('Elena', 'Acosta', { status: 'ALUMNI' });
  await seed('Fabio', 'Castro', { status: 'INACTIVE' });
  admin = await loginAs(ctx, school.admin);
}, 120_000);

afterAll(async () => {
  try {
    if (ctx)
      await cleanUp(ctx, [school?.id].filter(Boolean), [superAdmin?.userId, ...pendingUserIds]);
  } finally {
    await closeTestApp(ctx);
  }
}, 60_000);

/** Pide la lista con los filtros dados y devuelve el cuerpo. */
async function list(query: Record<string, string | number> = {}) {
  const response = await ctx
    .api()
    .get('/students')
    .set('Authorization', admin)
    .query(query)
    .expect(200);
  return response.body as {
    items: { id: string; firstNames: string; freshness: string; pendingActivation: boolean }[];
    total: number;
  };
}

const names = (body: { items: { firstNames: string }[] }) => body.items.map((s) => s.firstNames);

describe('GET /students (HU-28)', () => {
  it('sin filtros: activos por apellido, egresados al final y sin inactivos', async () => {
    const body = await list();
    expect(names(body)).toEqual(['Beto', 'Dario', 'Carla', 'Ana', 'Elena']);
    expect(body.total).toBe(5);
  });

  it('pagina en el servidor sin perder ni repetir filas al cruzar a los egresados', async () => {
    const pages = await Promise.all([1, 2, 3].map((page) => list({ page, pageSize: 2 })));
    expect(pages.flatMap(names)).toEqual(['Beto', 'Dario', 'Carla', 'Ana', 'Elena']);
    expect(pages.map((page) => page.total)).toEqual([5, 5, 5]);
  });

  it('busca por nombre sin importar mayúsculas y por parte del documento', async () => {
    expect(names(await list({ search: 'cArL' }))).toEqual(['Carla']);
    expect(names(await list({ search: 'zapata' }))).toEqual(['Ana']);

    const detail = await ctx
      .api()
      .get(`/students/${ids.Dario}`)
      .set('Authorization', admin)
      .expect(200);
    const documentPart = (detail.body.documentNumber as string).slice(2, 8);
    expect(names(await list({ search: documentPart }))).toContain('Dario');
  });

  it('filtra por grado, estado y semáforo', async () => {
    expect(names(await list({ grade: '11' }))).toEqual(['Ana']);
    expect(names(await list({ status: 'INACTIVE' }))).toEqual(['Fabio']);
    expect(names(await list({ status: 'ALUMNI' }))).toEqual(['Elena']);
    expect(names(await list({ freshness: 'YELLOW' }))).toEqual(['Carla']);
    // Quien nunca actualizó cuenta como rojo.
    expect(names(await list({ freshness: 'RED' }))).toEqual(['Dario']);
    expect(names(await list({ freshness: 'GREEN' }))).toEqual(['Beto', 'Ana', 'Elena']);
  });

  it('cada fila trae su semáforo y si la cuenta falta por activar, sin datos de contacto', async () => {
    const { items } = await list();
    const byName = Object.fromEntries(items.map((item) => [item.firstNames, item]));
    expect(byName.Ana).toMatchObject({ freshness: 'GREEN', pendingActivation: true });
    expect(byName.Beto).toMatchObject({ pendingActivation: false });
    expect(byName.Carla).toMatchObject({ freshness: 'YELLOW' });
    expect(byName.Ana).not.toHaveProperty('email');
    expect(byName.Ana).not.toHaveProperty('birthDate');
    expect(byName.Ana).not.toHaveProperty('userId');
  });

  it('filtra por cuentas pendientes de activar, con el total de ese filtro', async () => {
    const pending = await list({ pendingActivation: 'true' });
    expect(names(pending)).toEqual(['Ana']);
    expect(pending.total).toBe(1);

    const activated = await list({ pendingActivation: 'false' });
    expect(names(activated)).toEqual(['Beto', 'Dario', 'Carla', 'Elena']);
    expect(activated.total).toBe(4);
    // La paginación cuenta sobre lo filtrado, no sobre toda la lista.
    const secondPage = await list({ pendingActivation: 'false', page: 2, pageSize: 3 });
    expect(names(secondPage)).toEqual(['Elena']);
    expect(secondPage.total).toBe(4);
  });

  it('combina pendingActivation con los demás filtros', async () => {
    expect(names(await list({ pendingActivation: 'true', grade: '11' }))).toEqual(['Ana']);
    expect((await list({ pendingActivation: 'true', grade: '9' })).total).toBe(0);
    expect(names(await list({ pendingActivation: 'false', status: 'ALUMNI' }))).toEqual(['Elena']);
  });

  it.each([
    { pageSize: 101 },
    { pendingActivation: 'quizas' },
    { sort: 'name' },
    { status: 'GRADUATED' },
    { freshness: 'BLUE' },
    { search: 'x'.repeat(101) },
  ])('rechaza filtros inválidos o que no existen (%o)', async (query) => {
    const response = await ctx
      .api()
      .get('/students')
      .set('Authorization', admin)
      .query(query)
      .expect(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
  });
});

describe('GET /students/:id (HU-28)', () => {
  it('devuelve el detalle y deja STUDENT_VIEWED en la auditoría solo con el id', async () => {
    const response = await ctx
      .api()
      .get(`/students/${ids.Carla}`)
      .set('Authorization', admin)
      .expect(200);
    expect(response.body).toMatchObject({
      id: ids.Carla,
      firstNames: 'Carla',
      lastNames: 'Mendoza',
      freshness: 'YELLOW',
      birthDate: '2012-05-10',
    });

    const logs = await ctx.db.auditLog.findMany({
      where: { action: 'STUDENT_VIEWED', entityId: ids.Carla },
    });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ entityType: 'student', tenantId: school.id });
    expect(logs[0].metadata ?? {}).toEqual({});
  });
});

describe('PATCH /students/:id (HU-29)', () => {
  /** Manda el cambio con la sesión del admin del colegio. */
  const patch = (id: string, body: object) =>
    ctx.api().patch(`/students/${id}`).set('Authorization', admin).send(body);

  const historyOf = (id: string) =>
    ctx.tenants.forSchema(school.schemaName).dataChangeHistory.findMany({
      where: { studentId: id },
      orderBy: { field: 'asc' },
    });

  it('cambia grado y grupo, deja cada campo en el historial y audita STUDENT_UPDATED', async () => {
    const id = await createStudent(ctx, school, { firstNames: 'Gabriel', lastNames: 'Ortiz' });

    const response = await patch(id, { gradeCode: '10', groupName: ' 10B ' }).expect(200);
    expect(response.body).toMatchObject({
      id,
      gradeCode: '10',
      groupName: '10B',
      status: 'ACTIVE',
      freshness: 'GREEN',
    });
    expect(response.body.dataUpdatedAt).not.toBeNull();

    expect(await historyOf(id)).toEqual([
      expect.objectContaining({
        field: 'gradeCode',
        oldValue: '9',
        newValue: '10',
        source: 'ADMIN_EDIT',
        changedByUserId: school.admin.userId,
      }),
      expect.objectContaining({ field: 'groupName', oldValue: null, newValue: '10B' }),
    ]);
    const logs = await ctx.db.auditLog.findMany({
      where: { action: 'STUDENT_UPDATED', entityId: id },
    });
    expect(logs).toHaveLength(1);
    expect(logs[0].metadata).toEqual({ fields: ['gradeCode', 'groupName'] });
  });

  it('si nada cambia responde 200 sin historial, sin auditoría y sin tocar la fecha', async () => {
    const id = await createStudent(ctx, school, { firstNames: 'Hugo', lastNames: 'Pardo' });
    const before = await ctx.tenants
      .forSchema(school.schemaName)
      .student.findUniqueOrThrow({ where: { id } });

    await patch(id, { gradeCode: '9', status: 'ACTIVE' }).expect(200);

    expect(await historyOf(id)).toEqual([]);
    expect(
      await ctx.db.auditLog.count({ where: { action: 'STUDENT_UPDATED', entityId: id } }),
    ).toBe(0);
    const after = await ctx.tenants
      .forSchema(school.schemaName)
      .student.findUniqueOrThrow({ where: { id } });
    expect(after.dataUpdatedAt).toEqual(before.dataUpdatedAt);
    expect(after.updatedAt).toEqual(before.updatedAt);
  });

  it('pasa de activo a inactivo y de vuelta', async () => {
    const id = await createStudent(ctx, school, { firstNames: 'Ivan', lastNames: 'Rojas' });
    await patch(id, { status: 'INACTIVE' }).expect(200);
    const response = await patch(id, { status: 'ACTIVE' }).expect(200);
    expect(response.body.status).toBe('ACTIVE');
  });

  it.each([
    { body: {}, why: 'cuerpo vacío' },
    { body: { tenantId: randomUUID() }, why: 'campo de colegio' },
    { body: { gradeCode: '10', schemaName: 'tenant_000000000000' }, why: 'schema del colegio' },
    { body: { gradeCode: 'X9' }, why: 'grado que no existe' },
    { body: { gradeCode: null }, why: 'grado en null' },
    { body: { status: 'ALUMNI' }, why: 'graduar desde aquí' },
    { body: { readyToGraduate: true }, why: 'marca fuera de grado 11' },
  ])('responde 400 por $why y no cambia nada', async ({ body }) => {
    const id = await createStudent(ctx, school, { firstNames: 'Julia', lastNames: 'Suarez' });
    const response = await patch(id, body).expect(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
    expect(await historyOf(id)).toEqual([]);
  });

  it('bajar de grado 11 exige quitar la marca en la misma petición', async () => {
    const id = await createStudent(ctx, school, { firstNames: 'Karen', lastNames: 'Tovar' });
    await ctx.tenants.forSchema(school.schemaName).student.update({
      where: { id },
      data: { gradeCode: '11', readyToGraduate: true },
    });

    const rejected = await patch(id, { gradeCode: '10' }).expect(400);
    expect(rejected.body.details).toEqual([expect.objectContaining({ field: 'readyToGraduate' })]);
    await patch(id, { gradeCode: '10', readyToGraduate: false }).expect(200);
  });

  it('un egresado no vuelve a activo desde aquí', async () => {
    const id = await createStudent(ctx, school, { firstNames: 'Luis', lastNames: 'Uribe' });
    await ctx.tenants.forSchema(school.schemaName).student.update({
      where: { id },
      data: { status: 'ALUMNI' },
    });
    const response = await patch(id, { status: 'ACTIVE' }).expect(400);
    expect(response.body.details).toEqual([expect.objectContaining({ field: 'status' })]);
  });
});

describe('PATCH /students/:id/personal-data (HU-103)', () => {
  const correct = (id: string, body: object) =>
    ctx.api().patch(`/students/${id}/personal-data`).set('Authorization', admin).send(body);

  /** Matricula por la API, así queda también su cuenta y su documento en public. */
  async function enroll(birthDate = '2012-05-10') {
    const barrio = await ctx.db.neighborhood.findFirstOrThrow({ where: { isActive: true } });
    const { body } = await ctx
      .api()
      .post('/students')
      .set('Authorization', admin)
      .send({
        documentTypeCode: 'TI',
        documentNumber: randomUUID().replaceAll('-', '').toUpperCase(),
        firstNames: 'Nora',
        lastNames: 'Quintero',
        birthDate,
        genderCode: 'F',
        email: `corregir-${randomUUID()}@example.test`,
        localityId: barrio.localityId,
        neighborhoodId: barrio.id,
        gradeCode: '9',
      })
      .expect(201);
    const { userId } = await ctx.db.studentProfile.findUniqueOrThrow({
      where: { documentNumber: body.documentNumber },
    });
    return { student: body as StudentDetail, userId };
  }

  /** Activa la cuenta directo en la base y abre sesión. */
  async function activate(userId: string, email: string) {
    const password = `Prueba-${randomUUID()}`;
    await ctx.db.user.update({
      where: { id: userId },
      data: { status: 'ACTIVE', passwordHash: await new PasswordHasher().hash(password) },
    });
    return loginAs(ctx, { userId, email, password });
  }

  it('corrige el documento en la ficha y en el registro global, con historial', async () => {
    const { student, userId } = await enroll();
    const documentNumber = randomUUID().replaceAll('-', '').toUpperCase();

    const { body } = await correct(student.id, {
      documentTypeCode: 'CC',
      documentNumber: ` ${documentNumber.toLowerCase()} `,
      lastNames: 'QUINTERO ríos',
    }).expect(200);
    expect(body).toMatchObject({
      documentTypeCode: 'CC',
      documentNumber,
      lastNames: 'Quintero Ríos',
      pendingActivation: true,
      freshness: 'GREEN',
    });
    expect(await ctx.db.studentProfile.findUniqueOrThrow({ where: { userId } })).toMatchObject({
      documentTypeCode: 'CC',
      documentNumber,
      tenantId: school.id,
    });

    const history = await ctx.tenants
      .forSchema(school.schemaName)
      .dataChangeHistory.findMany({ where: { studentId: student.id }, orderBy: { field: 'asc' } });
    expect(history.map(({ field, newValue }) => [field, newValue])).toEqual([
      ['documentNumber', documentNumber],
      ['documentTypeCode', 'CC'],
      ['lastNames', 'Quintero Ríos'],
    ]);
    const log = await ctx.db.auditLog.findFirstOrThrow({
      where: { action: 'STUDENT_UPDATED', entityId: student.id },
    });
    expect(log.metadata).toEqual({ fields: ['documentTypeCode', 'documentNumber', 'lastNames'] });
  });

  it('un documento repetido responde 409 y no guarda nada, ni con dos a la vez', async () => {
    const [first, second] = [await enroll(), await enroll()];
    const { body } = await correct(first.student.id, {
      firstNames: 'Otra',
      documentNumber: second.student.documentNumber,
    }).expect(409);
    expect(body).toMatchObject({
      code: 'STUDENT_DOCUMENT_TAKEN',
      details: [{ field: 'documentNumber' }],
    });

    const documentNumber = randomUUID().replaceAll('-', '').toUpperCase();
    const replies = await Promise.all(
      [first, second].map(({ student }) => correct(student.id, { documentNumber })),
    );
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);

    // La ficha y el registro global siempre dicen lo mismo.
    for (const { student, userId } of [first, second]) {
      const row = await ctx.tenants
        .forSchema(school.schemaName)
        .student.findUniqueOrThrow({ where: { id: student.id } });
      const profile = await ctx.db.studentProfile.findUniqueOrThrow({ where: { userId } });
      expect(row.documentNumber).toBe(profile.documentNumber);
      expect(row.firstNames).toBe('Nora');
    }
  });

  it('corregir el correo sin activar anula el enlace anterior y manda otro', async () => {
    const { student, userId } = await enroll();
    const before = await ctx.db.oneTimeToken.findMany({ where: { userId, usedAt: null } });
    expect(before).toHaveLength(1);
    const email = `corregido-${randomUUID()}@example.test`;

    await correct(student.id, { email: email.toUpperCase() }).expect(200);

    expect(await ctx.db.user.findUniqueOrThrow({ where: { id: userId } })).toMatchObject({
      email,
      status: 'PENDING_ACTIVATION',
    });
    const after = await ctx.db.oneTimeToken.findMany({ where: { userId, usedAt: null } });
    expect(after).toHaveLength(1);
    expect(after[0]!.id).not.toBe(before[0]!.id);

    const taken = await correct(student.id, { email: school.admin.email }).expect(409);
    expect(taken.body.code).toBe('EMAIL_TAKEN');
  });

  it('con la cuenta activa rechaza el correo, pero deja corregir lo demás', async () => {
    const { student, userId } = await enroll();
    await activate(userId, student.email);

    const { body } = await correct(student.id, { email: 'otro@example.test' }).expect(400);
    expect(body.details).toEqual([expect.objectContaining({ field: 'email' })]);
    const saved = await correct(student.id, { email: student.email, phone: '3001112233' });
    expect(saved.body).toMatchObject({ phone: '3001112233', pendingActivation: false });
    expect((await ctx.db.user.findUniqueOrThrow({ where: { id: userId } })).email).toBe(
      student.email,
    );
  });

  it('si la fecha corregida lo hace menor, pide la autorización del acudiente', async () => {
    const { student, userId } = await enroll(`${new Date().getUTCFullYear() - 20}-01-10`);
    const auth = await activate(userId, student.email);
    const mine = (path: string) => ctx.api().get(path).set('Authorization', auth);
    await ctx
      .api()
      .post('/consents')
      .set('Authorization', auth)
      .send({ givenBy: 'STUDENT' })
      .expect(201);
    await mine('/me/student').expect(200);

    await correct(student.id, {
      birthDate: `${new Date().getUTCFullYear() - 15}-01-10`,
    }).expect(200);

    const blocked = await mine('/me/student').expect(403);
    expect(blocked.body.code).toBe('CONSENT_REQUIRED');
    const status = await mine('/consents/me').expect(200);
    expect(status.body).toEqual({ mustConsent: true, requiresGuardianConsent: true });

    await ctx
      .api()
      .post('/consents')
      .set('Authorization', auth)
      .send({
        givenBy: 'GUARDIAN',
        guardian: {
          fullName: 'Acudiente De Prueba',
          documentTypeCode: 'CC',
          documentNumber: '123PRUEBA',
          relationship: 'Madre',
        },
      })
      .expect(201);
    await mine('/me/student').expect(200);
  });

  it.each([
    { body: {}, why: 'cuerpo vacío' },
    { body: { firstNames: null }, why: 'nombre en null' },
    { body: { firstNames: ' ' }, why: 'nombre vacío' },
    { body: { birthDate: '1950-01-01' }, why: 'edad fuera de rango' },
    { body: { genderCode: 'XX' }, why: 'género que no existe' },
    { body: { neighborhoodId: 999_999 }, why: 'barrio que no existe' },
    { body: { gradeCode: '10' }, why: 'un dato académico' },
    { body: { tenantId: randomUUID() }, why: 'campo de colegio' },
  ])('responde 400 por $why', async ({ body }) => {
    const id = await createStudent(ctx, school, { firstNames: 'Olga', lastNames: 'Prada' });
    const response = await correct(id, body).expect(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
  });

  it('la ficha de un retirado no se corrige', async () => {
    const id = await createStudent(ctx, school, { firstNames: 'Pablo', lastNames: 'Rueda' });
    await ctx.tenants.forSchema(school.schemaName).student.update({
      where: { id },
      data: { status: 'INACTIVE', withdrawnAt: new Date() },
    });
    await correct(id, { firstNames: 'Paulo' }).expect(400);
  });
});

describe('GET /students/:id/history (HU-32)', () => {
  const history = (id: string, query: Record<string, string | number> = {}) =>
    ctx.api().get(`/students/${id}/history`).set('Authorization', admin).query(query);

  it('devuelve los cambios del más reciente al más antiguo con el correo del admin', async () => {
    const id = await createStudent(ctx, school, { firstNames: 'Marta', lastNames: 'Vargas' });
    const patch = (body: object) =>
      ctx.api().patch(`/students/${id}`).set('Authorization', admin).send(body).expect(200);
    await patch({ groupName: '9A' });
    await patch({ gradeCode: '10' });

    const response = await history(id).expect(200);
    expect(response.body).toMatchObject({ total: 2, page: 1, pageSize: 20 });
    const changedBy = { id: school.admin.userId, displayName: null, email: school.admin.email };
    expect(response.body.items).toEqual([
      expect.objectContaining({
        field: 'gradeCode',
        oldValue: '9',
        newValue: '10',
        source: 'ADMIN_EDIT',
        changedBy,
      }),
      expect.objectContaining({ field: 'groupName', oldValue: null, newValue: '9A', changedBy }),
    ]);

    const second = await history(id, { page: 2, pageSize: 1 }).expect(200);
    expect(second.body.items).toEqual([expect.objectContaining({ field: 'groupName' })]);
  });

  it('responde 404 si el estudiante no existe', async () => {
    const response = await history(randomUUID()).expect(404);
    expect(response.body.code).toBe('NOT_FOUND');
  });

  it.each([{ sort: 'changedAt' }, { search: 'x' }, { pageSize: 101 }, { page: 0 }])(
    'rechaza parámetros inválidos o que no existen (%o)',
    async (query) => {
      const response = await history(ids.Ana!, query).expect(400);
      expect(response.body.code).toBe('VALIDATION_FAILED');
    },
  );
});

describe('POST /students/graduate (HU-34)', () => {
  /** Manda los ids con la sesión indicada (por defecto, la del admin del colegio). */
  const graduate = (body: object, authorization = admin) =>
    ctx.api().post('/students/graduate').set('Authorization', authorization).send(body);

  const tenantDb = () => ctx.tenants.forSchema(school.schemaName);

  /** Crea un estudiante de grado 11 marcado por graduarse, salvo lo que se cambie. */
  async function candidate(
    data: {
      status?: 'ACTIVE' | 'ALUMNI' | 'INACTIVE';
      gradeCode?: string;
      readyToGraduate?: boolean;
    } = {},
  ) {
    const id = await createStudent(ctx, school, { firstNames: 'Grado', lastNames: 'Once' });
    await tenantDb().student.update({
      where: { id },
      data: { gradeCode: '11', readyToGraduate: true, ...data },
    });
    return id;
  }

  it('gradúa a un estudiante listo, deja historial y audita solo conteos', async () => {
    const id = await candidate();
    const logsBefore = await ctx.db.auditLog.count({
      where: { action: 'STUDENTS_GRADUATED', tenantId: school.id },
    });

    const response = await graduate({ studentIds: [id] }).expect(200);
    expect(response.body).toEqual({ graduated: 1, skipped: [] });

    const student = await tenantDb().student.findUniqueOrThrow({ where: { id } });
    expect(student.status).toBe('ALUMNI');
    expect(student.graduatedAt).not.toBeNull();
    const history = await tenantDb().dataChangeHistory.findMany({
      where: { studentId: id },
      orderBy: { field: 'asc' },
    });
    expect(history).toEqual([
      expect.objectContaining({
        field: 'graduatedAt',
        oldValue: null,
        newValue: student.graduatedAt!.toISOString().slice(0, 10),
        source: 'ADMIN_EDIT',
        changedByUserId: school.admin.userId,
      }),
      expect.objectContaining({
        field: 'status',
        oldValue: 'ACTIVE',
        newValue: 'ALUMNI',
        source: 'ADMIN_EDIT',
      }),
    ]);
    const logs = await ctx.db.auditLog.findMany({
      where: { action: 'STUDENTS_GRADUATED', tenantId: school.id },
      orderBy: { createdAt: 'desc' },
    });
    expect(logs).toHaveLength(logsBefore + 1);
    expect(logs[0].metadata).toEqual({ graduated: 1, skipped: 0 });
  });

  it('salta a cada uno con su motivo y no toca sus datos', async () => {
    const studentIds = [
      randomUUID(),
      await candidate({ status: 'ALUMNI' }),
      await candidate({ status: 'INACTIVE' }),
      await candidate({ gradeCode: '10', readyToGraduate: false }),
      await candidate({ readyToGraduate: false }),
    ];

    const response = await graduate({ studentIds }).expect(200);
    const reasons = [
      'NOT_FOUND',
      'ALREADY_ALUMNI',
      'INACTIVE',
      'NOT_GRADE_11',
      'NOT_READY_TO_GRADUATE',
    ];
    expect(response.body).toEqual({
      graduated: 0,
      skipped: studentIds.map((studentId, i) => ({ studentId, reason: reasons[i] })),
    });
    expect(
      await tenantDb().dataChangeHistory.count({ where: { studentId: { in: studentIds } } }),
    ).toBe(0);
    expect(
      await tenantDb().student.count({
        where: { id: { in: studentIds }, graduatedAt: { not: null } },
      }),
    ).toBe(0);
  });

  const repeated = randomUUID();
  it.each([
    { body: { studentIds: [] }, why: 'lista vacía' },
    { body: { studentIds: [repeated, repeated] }, why: 'ids repetidos' },
    { body: { studentIds: ['123'] }, why: 'un id que no es uuid' },
    { body: { studentIds: Array.from({ length: 501 }, () => randomUUID()) }, why: 'más de 500' },
    { body: { studentIds: [randomUUID()], tenantId: randomUUID() }, why: 'un campo extra' },
  ])('responde 400 por $why', async ({ body }) => {
    const response = await graduate(body).expect(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
  });

  it('un estudiante no puede graduar (403)', async () => {
    const password = `Prueba-${randomUUID()}`;
    const email = `graduar-${randomUUID()}@example.test`;
    const account = await ctx.db.user.create({
      data: {
        email,
        status: 'ACTIVE',
        passwordHash: await new PasswordHasher().hash(password),
        memberships: { create: { tenantId: school.id, role: 'STUDENT' } },
      },
    });
    const authorization = await loginAs(ctx, { userId: account.id, email, password });
    const id = await candidate();

    await graduate({ studentIds: [id] }, authorization).expect(403);
    const student = await tenantDb().student.findUniqueOrThrow({ where: { id } });
    expect(student.status).toBe('ACTIVE');
  });
});

describe('PUT /me/student/occupation (HU-35)', () => {
  const working = {
    status: 'WORKING',
    workPlace: '  Puerto de Barranquilla ',
    workSince: '2026-02-01',
  };
  const both = {
    status: 'BOTH',
    studyPlace: 'Universidad Ficticia',
    studySince: '2026-01-15',
    workPlace: 'Puerto de Barranquilla',
    workSince: '2026-02-01',
  };

  const tenantDb = () => ctx.tenants.forSchema(school.schemaName);

  /** Estudiante con cuenta activa y consentimiento dado, con su sesión. */
  async function studentAccount(status: 'ACTIVE' | 'ALUMNI') {
    const password = `Prueba-${randomUUID()}`;
    const email = `ocupacion-${randomUUID()}@example.test`;
    const account = await ctx.db.user.create({
      data: {
        email,
        status: 'ACTIVE',
        passwordHash: await new PasswordHasher().hash(password),
        memberships: { create: { tenantId: school.id, role: 'STUDENT' } },
      },
    });
    const id = await createStudent(ctx, school, { firstNames: 'Ocupacion', lastNames: 'Prueba' });
    await tenantDb().student.update({ where: { id }, data: { userId: account.id, status } });
    const authorization = await loginAs(ctx, { userId: account.id, email, password });
    // createStudent crea un menor: el acudiente acepta antes de usar la plataforma (HU-31).
    await ctx
      .api()
      .post('/consents')
      .set('Authorization', authorization)
      .send({
        givenBy: 'GUARDIAN',
        guardian: {
          fullName: 'Acudiente de prueba',
          documentTypeCode: 'CC',
          documentNumber: '123FAKE',
          relationship: 'Madre',
        },
      })
      .expect(201);
    return { id, userId: account.id, authorization };
  }

  const put = (authorization: string, body: object) =>
    ctx.api().put('/me/student/occupation').set('Authorization', authorization).send(body);

  const historyOf = (studentId: string) =>
    tenantDb().dataChangeHistory.findMany({ where: { studentId }, orderBy: { field: 'asc' } });

  let alumni: Awaited<ReturnType<typeof studentAccount>>;

  beforeAll(async () => {
    alumni = await studentAccount('ALUMNI');
  });

  it('guarda la ocupación del egresado, deja historial y mueve data_updated_at', async () => {
    const before = await tenantDb().student.findUniqueOrThrow({ where: { id: alumni.id } });

    const response = await put(alumni.authorization, working).expect(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toMatchObject({
      id: alumni.id,
      occupationStatus: 'WORKING',
      studyPlace: null,
      studySince: null,
      workPlace: 'Puerto de Barranquilla',
      workSince: '2026-02-01',
      occupationPlace: 'Puerto de Barranquilla',
      occupationSince: '2026-02-01',
    });

    const row = await tenantDb().student.findUniqueOrThrow({ where: { id: alumni.id } });
    expect(row).toMatchObject({
      occupationStatus: 'WORKING',
      studyPlace: null,
      workPlace: 'Puerto de Barranquilla',
      workSince: new Date('2026-02-01'),
    });
    expect(row.dataUpdatedAt!.getTime()).toBeGreaterThan(before.dataUpdatedAt?.getTime() ?? 0);
    expect(await historyOf(alumni.id)).toMatchObject(
      ['occupationStatus', 'workPlace', 'workSince'].map((field) => ({
        field,
        oldValue: null,
        source: 'STUDENT_PROFILE',
        changedByUserId: alumni.userId,
      })),
    );
    const log = await ctx.db.auditLog.findFirstOrThrow({
      where: { action: 'STUDENT_UPDATED', entityId: alumni.id },
    });
    expect(log.metadata).toEqual({
      fields: ['occupationStatus', 'workPlace', 'workSince'],
    });
  });

  it('repetir lo mismo no escribe historial ni mueve la fecha', async () => {
    await put(alumni.authorization, working).expect(200);
    const before = await tenantDb().student.findUniqueOrThrow({ where: { id: alumni.id } });
    const historyBefore = await historyOf(alumni.id);

    await put(alumni.authorization, working).expect(200);

    expect(await historyOf(alumni.id)).toHaveLength(historyBefore.length);
    const after = await tenantDb().student.findUniqueOrThrow({ where: { id: alumni.id } });
    expect(after.dataUpdatedAt).toEqual(before.dataUpdatedAt);
  });

  it('con BOTH guarda las dos parejas por separado', async () => {
    const response = await put(alumni.authorization, both).expect(200);
    const { status, ...pairs } = both;
    expect(response.body).toMatchObject({
      occupationStatus: status,
      ...pairs,
      // Los obsoletos salen de la pareja de estudio.
      occupationPlace: pairs.studyPlace,
      occupationSince: pairs.studySince,
    });
  });

  it('el formulario viejo con BOTH llena las dos parejas', async () => {
    const response = await put(alumni.authorization, {
      status: 'BOTH',
      place: 'SENA',
      since: '2026-03-01',
    }).expect(200);
    expect(response.body).toMatchObject({
      studyPlace: 'SENA',
      studySince: '2026-03-01',
      workPlace: 'SENA',
      workSince: '2026-03-01',
    });
  });

  it('con NEITHER sin más datos borra el lugar y la fecha', async () => {
    const response = await put(alumni.authorization, { status: 'NEITHER' }).expect(200);
    expect(response.body).toMatchObject({
      occupationStatus: 'NEITHER',
      studyPlace: null,
      studySince: null,
      workPlace: null,
      workSince: null,
      occupationPlace: null,
      occupationSince: null,
    });
  });

  it.each([
    { body: { status: 'NEITHER', place: 'Empresa' }, field: 'place' },
    { body: { status: 'WORKING', since: '2999-01-01' }, field: 'since' },
    { body: { status: 'STUDYING', workPlace: 'Empresa' }, field: 'workPlace' },
    { body: { status: 'WORKING', studySince: '2026-01-01' }, field: 'studySince' },
    { body: { status: 'BOTH', workSince: '2999-01-01' }, field: 'workSince' },
    { body: { status: 'BOTH', studyPlace: 'x'.repeat(151) }, field: 'studyPlace' },
    { body: { status: 'WORKING', since: '2026-02-30' }, field: 'since' },
    { body: { status: 'WORKING', place: 'x'.repeat(151) }, field: 'place' },
    { body: { status: 'WORKING', studentId: randomUUID() }, field: 'studentId' },
    { body: {}, field: 'status' },
  ])('responde 400 en $field', async ({ body, field }) => {
    const response = await put(alumni.authorization, body).expect(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
    expect(response.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field })]),
    );
  });

  it('un estudiante que no es egresado recibe 403 y no cambia', async () => {
    const active = await studentAccount('ACTIVE');
    const response = await put(active.authorization, working).expect(403);
    expect(response.body.code).toBe('FORBIDDEN');
    const row = await tenantDb().student.findUniqueOrThrow({ where: { id: active.id } });
    expect(row.occupationStatus).toBeNull();
    expect(await historyOf(active.id)).toEqual([]);
  });

  it('el admin del colegio no puede usarlo (403 por rol)', async () => {
    await put(admin, working).expect(403);
  });
});

describe('POST /students: formato del nombre (HU-80)', () => {
  /** Formulario válido; solo cambian los nombres de cada caso. */
  async function form(firstNames: string, lastNames: string) {
    const barrio = await ctx.db.neighborhood.findFirstOrThrow({ where: { isActive: true } });
    const id = randomUUID();
    return {
      documentTypeCode: 'TI',
      documentNumber: id.replaceAll('-', '').toUpperCase(),
      firstNames,
      lastNames,
      birthDate: '2012-05-10',
      genderCode: 'F',
      email: `nombre-${id}@example.test`,
      localityId: barrio.localityId,
      neighborhoodId: barrio.id,
      gradeCode: '9',
    };
  }

  const create = (body: object) =>
    ctx.api().post('/students').set('Authorization', admin).send(body);

  it('guarda con mayúscula inicial lo que llega todo en mayúscula o minúscula', async () => {
    const response = await create(await form('  MARÍA  josé ', 'DE LA HOZ')).expect(201);
    expect(response.body).toMatchObject({ firstNames: 'María José', lastNames: 'De la Hoz' });
  });

  it('responde 400 si el nombre trae números o símbolos', async () => {
    const response = await create(await form('Ana2', 'Pérez @')).expect(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
  });
});
