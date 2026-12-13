import { randomUUID } from 'node:crypto';
import { Role } from '@nexoedu/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TokenService } from '../src/core/auth/token.service';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';
import {
  createSchoolWithAdmin,
  createSuperAdmin,
  loginAs,
  type TestSchool,
} from './helpers/fixtures';
import { cleanUp } from './helpers/db';

/**
 * Plantilla de carga masiva (HU-36) contra Postgres real: solo el admin del
 * colegio puede descargarla, en xlsx (por defecto) o csv.
 */

let ctx: TestApp;
let school: TestSchool;
let adminAuth: string;
let superAdminId: string;

beforeAll(async () => {
  ctx = await createTestApp();
  const superAccount = await createSuperAdmin(ctx);
  superAdminId = superAccount.userId;
  const superAdmin = await loginAs(ctx, superAccount);
  school = await createSchoolWithAdmin(ctx, superAdmin, 'Imports');
  adminAuth = await loginAs(ctx, school.admin);
}, 120_000);

afterAll(async () => {
  try {
    if (ctx && school) await cleanUp(ctx, [school.id], [superAdminId]);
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
