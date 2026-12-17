import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NotificationsRepository } from '../src/modules/notifications/notifications.repository';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';
import { cleanUp } from './helpers/db';
import { createSuperAdmin, loginAs, type TestAccount } from './helpers/fixtures';

/**
 * Notificaciones in-app (HU-50) contra Postgres real. Se usan dos superadmins
 * porque las notificaciones son de cualquier rol y no necesitan colegio.
 */

let ctx: TestApp;
let notifications: NotificationsService;
let userA: TestAccount;
let userB: TestAccount;
let tokenA: string;
let tokenB: string;

beforeAll(async () => {
  ctx = await createTestApp();
  notifications = ctx.app.get(NotificationsService);
  userA = await createSuperAdmin(ctx);
  userB = await createSuperAdmin(ctx);
  tokenA = await loginAs(ctx, userA);
  tokenB = await loginAs(ctx, userB);
}, 60_000);

afterAll(async () => {
  try {
    if (ctx) await cleanUp(ctx, [], [userA?.userId, userB?.userId].filter(Boolean));
  } finally {
    await closeTestApp(ctx);
  }
}, 60_000);

const list = (token: string, query = '') =>
  ctx.api().get(`/notifications${query}`).set('Authorization', token);
const unread = (token: string) =>
  ctx.api().get('/notifications/unread-count').set('Authorization', token).expect(200);
const read = (token: string, id: string) =>
  ctx.api().post(`/notifications/${id}/read`).set('Authorization', token);

describe('Notificaciones in-app', () => {
  it('revierte el primer lote si falla un lote posterior', async () => {
    const repo = ctx.app.get(NotificationsRepository);
    const title = 'Prueba de reversión de lotes';
    const data = { type: 'CAMPAIGN_REMINDER' as const, title, body: 'Actualiza tus datos' };
    await expect(
      repo.createBatches([
        [{ ...data, userId: userA.userId }],
        [{ ...data, userId: randomUUID() }],
      ]),
    ).rejects.toThrow();
    expect(await ctx.db.notification.count({ where: { userId: userA.userId, title } })).toBe(0);
  });

  it('lista solo las propias, la más reciente primero, y pagina', async () => {
    await notifications.notify(userA.userId, {
      type: 'CAMPAIGN_NEW',
      title: 'Primera',
      body: 'Cuerpo 1',
      link: '/me/campaigns',
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    await notifications.notify(userA.userId, {
      type: 'IMPORT_FINISHED',
      title: 'Segunda',
      body: 'Cuerpo 2',
    });
    await notifications.notify(userB.userId, {
      type: 'CAMPAIGN_REMINDER',
      title: 'De B',
      body: 'Solo para B',
    });

    const response = await list(tokenA).expect(200);
    expect(response.body.total).toBe(2);
    expect(response.body.items.map((n: { title: string }) => n.title)).toEqual([
      'Segunda',
      'Primera',
    ]);
    expect(response.body.items[1]).toMatchObject({
      type: 'CAMPAIGN_NEW',
      link: '/me/campaigns',
      readAt: null,
    });
    expect(response.body.items[0].link).toBeNull();

    const secondPage = await list(tokenA, '?page=2&pageSize=1').expect(200);
    expect(secondPage.body).toMatchObject({ total: 2, page: 2, pageSize: 1 });
    expect(secondPage.body.items.map((n: { title: string }) => n.title)).toEqual(['Primera']);

    const forB = await list(tokenB).expect(200);
    expect(forB.body.items.map((n: { title: string }) => n.title)).toEqual(['De B']);
  });

  it('rechaza una paginación fuera de rango', async () => {
    await list(tokenA, '?pageSize=101').expect(400);
    await list(tokenA, '?page=0').expect(400);
  });

  it('el contador baja al leer y marcar dos veces es idempotente (204)', async () => {
    expect((await unread(tokenA)).body).toEqual({ count: 2 });
    const [first] = (await list(tokenA).expect(200)).body.items as { id: string }[];

    await read(tokenA, first!.id).expect(204);
    expect((await unread(tokenA)).body).toEqual({ count: 1 });

    const firstRead = await ctx.db.notification.findUniqueOrThrow({ where: { id: first!.id } });
    expect(firstRead.readAt).not.toBeNull();
    await read(tokenA, first!.id).expect(204);
    const secondRead = await ctx.db.notification.findUniqueOrThrow({ where: { id: first!.id } });
    expect(secondRead.readAt).toEqual(firstRead.readAt);
    expect((await unread(tokenA)).body).toEqual({ count: 1 });
  });

  it('responde 404 si la notificación no existe o es de otra persona', async () => {
    const [mine] = (await list(tokenA).expect(200)).body.items as { id: string }[];
    const stranger = await read(tokenB, mine!.id).expect(404);
    expect(stranger.body.code).toBe('NOT_FOUND');
    await read(tokenA, randomUUID()).expect(404);
    await read(tokenA, 'no-es-un-uuid').expect(400);
  });

  it('exige sesión (401)', async () => {
    await ctx.api().get('/notifications').expect(401);
    await ctx.api().get('/notifications/unread-count').expect(401);
    await ctx.api().post(`/notifications/${randomUUID()}/read`).expect(401);
  });
});
