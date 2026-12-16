import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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

  it.each([
    { pageSize: 101 },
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
