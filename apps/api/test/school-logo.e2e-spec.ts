import { rmSync } from 'node:fs';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';
import { cleanUp } from './helpers/db';
import {
  createSchoolWithAdmin,
  createSuperAdmin,
  loginAs,
  type TestAccount,
  type TestSchool,
} from './helpers/fixtures';

// El límite de tamaño se lee al cargar el módulo, así que se fija antes de los imports.
const uploads = vi.hoisted(() => {
  const dir = process
    .getBuiltinModule('node:fs')
    .mkdtempSync(`${process.getBuiltinModule('node:os').tmpdir()}/nexoedu-e2e-logos-`);
  process.env.CAMPAIGN_IMAGE_MAX_MB = '1';
  process.env.STORAGE_PROVIDER = 'local';
  process.env.STORAGE_LOCAL_DIR = dir;
  return dir;
});

let ctx: TestApp;
let superAdmin: TestAccount;
let superToken: string;
let school: TestSchool;
let admin: string;

const picture = () =>
  sharp({ create: { width: 900, height: 900, channels: 3, background: '#3366cc' } })
    .png()
    .toBuffer();
const upload = async (data: Buffer, token = admin) =>
  ctx.api().put('/school/logo').set('Authorization', token).attach('image', data, 'logo.png');
/** El enlace firmado empieza por /api, que en las pruebas no existe. */
const download = (url: string) => ctx.api().get(url.replace(/^\/api/, ''));

beforeAll(async () => {
  ctx = await createTestApp();
  superAdmin = await createSuperAdmin(ctx);
  superToken = await loginAs(ctx, superAdmin);
  school = await createSchoolWithAdmin(ctx, superToken, 'LOGO');
  admin = await loginAs(ctx, school.admin);
}, 120_000);

afterAll(async () => {
  try {
    if (ctx) await cleanUp(ctx, [school?.id].filter(Boolean), [superAdmin?.userId]);
  } finally {
    await closeTestApp(ctx);
    rmSync(uploads, { recursive: true, force: true });
  }
});

describe('Logo del colegio (HU-26)', () => {
  it('empieza sin logo, lo sube, lo descarga reducido y el cambio borra el anterior', async () => {
    const empty = await ctx.api().get('/school/logo').set('Authorization', admin).expect(200);
    expect(empty.body).toEqual({ logoUrl: null });

    const first = await upload(await picture());
    expect(first.status).toBe(200);
    expect(first.body.logoUrl).toMatch(/^\/api\/files\/logos\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp/);
    const file = await download(first.body.logoUrl).expect(200);
    expect((await sharp(file.body).metadata()).width).toBe(512);

    const second = await upload(await picture());
    expect(second.body.logoUrl).not.toBe(first.body.logoUrl);
    await download(first.body.logoUrl).expect(404);

    const audit = await ctx.db.auditLog.findMany({
      where: { action: 'TENANT_LOGO_UPDATED', entityId: school.id },
    });
    expect(audit).toHaveLength(2);
  });

  it('rechaza lo que no es imagen, lo que pesa de más y el envío sin archivo', async () => {
    const wrong = await upload(Buffer.from('esto no es una imagen'));
    expect(wrong.body.code).toBe('FILE_TYPE_NOT_ALLOWED');
    const big = await upload(Buffer.alloc(1024 * 1024 + 1));
    expect([big.status, big.body.code]).toEqual([413, 'FILE_TOO_LARGE']);
    const none = await ctx.api().put('/school/logo').set('Authorization', admin).expect(400);
    expect(none.body.code).toBe('VALIDATION_FAILED');
  });

  it('el superadmin y quien no tiene sesión no pueden usarlo', async () => {
    await ctx.api().get('/school/logo').expect(401);
    await ctx.api().get('/school/logo').set('Authorization', superToken).expect(403);
    expect((await upload(await picture(), superToken)).status).toBe(403);
  });
});
