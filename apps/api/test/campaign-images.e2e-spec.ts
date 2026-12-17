import { rmSync } from 'node:fs';
import path from 'node:path';
import { CampaignStatus } from '@nexoedu/shared';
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
  // Los imports no existen todavía dentro de vi.hoisted: se pide el módulo de fs por proceso.
  const dir = process
    .getBuiltinModule('node:fs')
    .mkdtempSync(`${process.getBuiltinModule('node:os').tmpdir()}/nexoedu-e2e-images-`);
  process.env.CAMPAIGN_IMAGE_MAX_MB = '1';
  process.env.STORAGE_PROVIDER = 'local';
  process.env.STORAGE_LOCAL_DIR = dir;
  return dir;
});

let ctx: TestApp;
let superAdmin: TestAccount;
let school: TestSchool;
let admin: string;
let superToken: string;

const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const payload = () => ({
  title: 'Campaña con imagen',
  description: 'Actualiza tu correo.',
  startsAt: future(2),
  endsAt: future(3),
  status: CampaignStatus.DRAFT,
  fieldsToUpdate: ['email'],
  emailMessage: 'Gracias.',
});
const picture = (format: 'jpeg' | 'png') =>
  sharp({ create: { width: 16, height: 16, channels: 3, background: '#3366cc' } })
    .toFormat(format)
    .toBuffer();

beforeAll(async () => {
  ctx = await createTestApp();
  superAdmin = await createSuperAdmin(ctx);
  superToken = await loginAs(ctx, superAdmin);
  school = await createSchoolWithAdmin(ctx, superToken, 'IMG');
  admin = await loginAs(ctx, school.admin);
}, 120_000);

afterAll(async () => {
  try {
    if (ctx) await cleanUp(ctx, [school?.id].filter(Boolean), [superAdmin?.userId]);
    await ctx?.db.districtCampaign.deleteMany({ where: { title: payload().title } });
  } finally {
    await closeTestApp(ctx);
    rmSync(uploads, { recursive: true, force: true });
  }
});

describe('Imagen de la tarjeta de campaña (HU-76)', () => {
  it('el admin sube una imagen, recibe imageUrl firmada y la puede descargar como WebP', async () => {
    const created = await ctx.api().post('/campaigns').set('Authorization', admin).send(payload());
    expect(created.body.imageUrl).toBeNull();
    const url = `/campaigns/${created.body.id}`;

    const uploaded = await ctx
      .api()
      .put(`${url}/image`)
      .set('Authorization', admin)
      .attach('image', await picture('jpeg'), { filename: 'foto-de-mi-hijo.jpg' })
      .expect(200);
    const imageUrl: string = uploaded.body.imageUrl;
    expect(imageUrl).toMatch(/^\/api\/files\/campaigns\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp\?exp=/);
    expect(imageUrl).not.toContain('foto-de-mi-hijo');

    // El enlace funciona sin sesión (la firma es la autorización), pasando por la ruta sin /api.
    const file = await ctx
      .api()
      .get(imageUrl.replace('/api', ''))
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(file.headers['content-type']).toBe('image/webp');
    expect(file.headers['x-content-type-options']).toBe('nosniff');
    expect(file.headers['cache-control']).toMatch(/^private, max-age=\d+$/);
    expect((await sharp(file.body as Buffer).metadata()).format).toBe('webp');

    // La lista y el detalle también traen la URL firmada.
    const detail = await ctx.api().get(url).set('Authorization', admin).expect(200);
    expect(detail.body.imageUrl).toContain('/api/files/campaigns/');

    // Al cambiar la imagen, la anterior deja de existir.
    const second = await ctx
      .api()
      .put(`${url}/image`)
      .set('Authorization', admin)
      .attach('image', await picture('png'), { filename: 'otra.png' })
      .expect(200);
    expect(second.body.imageUrl).not.toBe(imageUrl);
    await ctx.api().get(imageUrl.replace('/api', '')).expect(404);

    const audit = await ctx.db.auditLog.findFirst({
      where: { action: 'CAMPAIGN_IMAGE_UPDATED', entityId: created.body.id },
    });
    expect(audit?.metadata).toEqual({ campaignId: created.body.id });
  });

  it('rechaza enlaces con firma mala, vencidos o con una clave alterada', async () => {
    const created = await ctx.api().post('/campaigns').set('Authorization', admin).send(payload());
    const uploaded = await ctx
      .api()
      .put(`/campaigns/${created.body.id}/image`)
      .set('Authorization', admin)
      .attach('image', await picture('png'), { filename: 'a.png' })
      .expect(200);
    const link: string = uploaded.body.imageUrl.replace('/api', '');
    // Cambiamos el primer carácter de la firma por otro distinto (si ya era "0", un "0" no la alteraría).
    const tampered = link.replace(/sig=([0-9a-f])/, (_, first: string) =>
      first === '0' ? 'sig=1' : 'sig=0',
    );
    await ctx.api().get(tampered).expect(404);
    await ctx
      .api()
      .get(link.replace(/exp=\d+/, 'exp=1'))
      .expect(404);
    await ctx.api().get(link.replace('campaigns/', 'campaigns/../')).expect(404);
  });

  it('responde 400 FILE_TYPE_NOT_ALLOWED si el contenido no es JPG, PNG ni WebP', async () => {
    const created = await ctx.api().post('/campaigns').set('Authorization', admin).send(payload());
    const response = await ctx
      .api()
      .put(`/campaigns/${created.body.id}/image`)
      .set('Authorization', admin)
      // La extensión y el tipo dicen "png", pero el contenido es texto.
      .attach('image', Buffer.from('esto no es una imagen'), {
        filename: 'falsa.png',
        contentType: 'image/png',
      })
      .expect(400);
    expect(response.body.code).toBe('FILE_TYPE_NOT_ALLOWED');
  });

  it('responde 400 VALIDATION_FAILED si falta el campo image', async () => {
    const created = await ctx.api().post('/campaigns').set('Authorization', admin).send(payload());
    const response = await ctx
      .api()
      .put(`/campaigns/${created.body.id}/image`)
      .set('Authorization', admin)
      .expect(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
  });

  it('responde 413 FILE_TOO_LARGE si pasa de CAMPAIGN_IMAGE_MAX_MB', async () => {
    const created = await ctx.api().post('/campaigns').set('Authorization', admin).send(payload());
    const response = await ctx
      .api()
      .put(`/campaigns/${created.body.id}/image`)
      .set('Authorization', admin)
      .attach('image', Buffer.alloc(1024 * 1024 + 1024), { filename: 'grande.png' })
      .expect(413);
    expect(response.body.code).toBe('FILE_TOO_LARGE');
  });

  it('el superadmin sube la imagen de una campaña distrital y el admin no puede', async () => {
    const created = await ctx
      .api()
      .post('/district-campaigns')
      .set('Authorization', superToken)
      .send({ ...payload(), scope: 'ALL' })
      .expect(201);
    const url = `/district-campaigns/${created.body.id}/image`;
    await ctx
      .api()
      .put(url)
      .set('Authorization', admin)
      .attach('image', await picture('png'), { filename: 'a.png' })
      .expect(403);
    const uploaded = await ctx
      .api()
      .put(url)
      .set('Authorization', superToken)
      .attach('image', await picture('png'), { filename: 'a.png' })
      .expect(200);
    expect(uploaded.body.imageUrl).toContain('/api/files/campaigns/district/');
    expect(path.basename(uploaded.body.imageUrl.split('?')[0])).toMatch(/\.webp$/);
  });
});
