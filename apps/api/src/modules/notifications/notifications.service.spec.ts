import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { NotificationsRepository } from './notifications.repository';
import { NotificationsService } from './notifications.service';

const input = {
  type: 'CAMPAIGN_NEW',
  title: ' Campaña nueva ',
  body: 'Actualiza tus datos',
} as const;

function setup() {
  const repository = {
    createMany: vi.fn().mockImplementation((rows: unknown[]) => Promise.resolve(rows.length)),
    createBatches: vi.fn((batches: unknown[][]) => Promise.resolve(batches.flat().length)),
    findPage: vi.fn(),
    countUnread: vi.fn(),
    markRead: vi.fn(),
  };
  const service = new NotificationsService(repository as unknown as NotificationsRepository);
  return { service, repository };
}

describe('NotificationsService.notify', () => {
  it('guarda una fila con el contenido ya recortado y sin colegio por defecto', async () => {
    const { service, repository } = setup();
    await service.notify('user-1', input);
    expect(repository.createMany).toHaveBeenCalledWith([
      {
        userId: 'user-1',
        type: 'CAMPAIGN_NEW',
        title: 'Campaña nueva',
        body: 'Actualiza tus datos',
        link: null,
        tenantId: null,
      },
    ]);
  });

  it('no guarda nada si el enlace no es interno', async () => {
    const { service, repository } = setup();
    await expect(service.notify('user-1', { ...input, link: 'http://x' })).rejects.toThrow();
    expect(repository.createMany).not.toHaveBeenCalled();
  });
});

describe('NotificationsService.notifyMany', () => {
  it('inserta 2.500 destinatarios en 3 lotes (1.000, 1.000 y 500)', async () => {
    const { service, repository } = setup();
    const ids = Array.from({ length: 2500 }, (_, i) => `user-${i}`);
    const created = await service.notifyMany(ids, { ...input, tenantId: 'school-1' });
    expect(created).toBe(2500);
    expect(repository.createBatches.mock.calls[0]?.[0].map((rows) => rows.length)).toEqual([
      1000, 1000, 500,
    ]);
    expect(repository.createBatches.mock.calls[0]?.[0][0]?.[0]).toMatchObject({
      tenantId: 'school-1',
    });
  });

  it('quita los ids repetidos', async () => {
    const { service, repository } = setup();
    const created = await service.notifyMany(['a', 'b', 'a', 'b', 'c'], input);
    expect(created).toBe(3);
    const rows = repository.createBatches.mock.calls[0]?.[0][0] as { userId: string }[];
    expect(rows.map((row) => row.userId)).toEqual(['a', 'b', 'c']);
  });

  it('con una lista vacía no hace nada', async () => {
    const { service, repository } = setup();
    expect(await service.notifyMany([], input)).toBe(0);
    expect(repository.createBatches).not.toHaveBeenCalled();
  });
});

describe('NotificationsService.list y unreadCount', () => {
  it('pasa el usuario al repositorio y devuelve fechas ISO', async () => {
    const { service, repository } = setup();
    repository.findPage.mockResolvedValue({
      items: [
        {
          id: 'n-1',
          userId: 'user-1',
          tenantId: null,
          type: 'IMPORT_FINISHED',
          title: 'Carga lista',
          body: 'Terminó',
          link: '/admin/imports',
          readAt: null,
          createdAt: new Date('2026-12-15T10:00:00Z'),
        },
      ],
      total: 21,
    });
    const page = await service.list('user-1', { page: 2, pageSize: 20 });
    expect(repository.findPage).toHaveBeenCalledWith('user-1', 20, 20);
    expect(page).toMatchObject({ total: 21, page: 2, pageSize: 20 });
    expect(page.items[0]).toMatchObject({ readAt: null, createdAt: '2026-12-15T10:00:00.000Z' });
  });

  it('cuenta las no leídas del usuario', async () => {
    const { service, repository } = setup();
    repository.countUnread.mockResolvedValue(4);
    expect(await service.unreadCount('user-1')).toEqual({ count: 4 });
    expect(repository.countUnread).toHaveBeenCalledWith('user-1');
  });
});

describe('NotificationsService.markRead', () => {
  it('marca una notificación propia', async () => {
    const { service, repository } = setup();
    repository.markRead.mockResolvedValue(true);
    await expect(service.markRead('user-1', 'n-1')).resolves.toBeUndefined();
    expect(repository.markRead).toHaveBeenCalledWith('n-1', 'user-1');
  });

  it('responde 404 si no existe o es de otro usuario', async () => {
    const { service, repository } = setup();
    repository.markRead.mockResolvedValue(false);
    const error = await service.markRead('user-1', 'n-9').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundException);
    expect((error as NotFoundException).getResponse()).toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  });
});
