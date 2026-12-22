import { describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../../generated/tenant/client';
import type { StudentHistoryRepository } from './student-history.repository';
import { StudentHistoryService } from './student-history.service';
import type { StudentIdentityService } from './student-identity.service';

const tx = {} as Prisma.TransactionClient;
const before: { phone: string | null; address: string | null } = {
  phone: '300',
  address: 'Calle 1',
};

function setup() {
  const repository = {
    insertChanges: vi.fn().mockResolvedValue(undefined),
    touchDataUpdatedAt: vi.fn().mockResolvedValue(undefined),
    findPage: vi.fn().mockResolvedValue({ rows: [], total: 0 }),
    findStudentNamesByUserIds: vi.fn().mockResolvedValue([]),
  };
  const identities = { findEmailsByUserIds: vi.fn().mockResolvedValue(new Map()) };
  const service = new StudentHistoryService(
    repository as unknown as StudentHistoryRepository,
    identities as unknown as StudentIdentityService,
  );
  return { service, repository, identities };
}

/** Fila del historial como la entrega el repositorio. */
const historyRow = (id: string, changedByUserId: string | null) => ({
  id,
  field: 'phone',
  oldValue: null,
  newValue: '300',
  source: 'ADMIN_EDIT' as const,
  changedAt: new Date('2026-12-20T15:00:00.000Z'),
  changedByUserId,
});

describe('StudentHistoryService.recordChanges', () => {
  it('no escribe nada si no hubo cambios', async () => {
    const { service, repository } = setup();
    const result = await service.recordChanges(tx, {
      studentId: 's-1',
      before,
      after: { ...before },
      fields: ['phone', 'address'],
      source: 'ADMIN_EDIT',
      changedByUserId: 'u-1',
    });
    expect(result).toEqual([]);
    expect(repository.insertChanges).not.toHaveBeenCalled();
    expect(repository.touchDataUpdatedAt).not.toHaveBeenCalled();
  });

  it('inserta una fila por cambio con origen y usuario, y toca data_updated_at', async () => {
    const { service, repository } = setup();
    const after = { phone: '311', address: null };
    const result = await service.recordChanges(tx, {
      studentId: 's-1',
      before,
      after,
      fields: ['phone', 'address'],
      source: 'STUDENT_PROFILE',
      changedByUserId: 'u-9',
    });

    expect(result).toHaveLength(2);
    const rows = repository.insertChanges.mock.calls[0][1];
    expect(repository.insertChanges.mock.calls[0][0]).toBe(tx);
    expect(rows).toEqual([
      expect.objectContaining({
        studentId: 's-1',
        field: 'phone',
        oldValue: '300',
        newValue: '311',
        source: 'STUDENT_PROFILE',
        changedByUserId: 'u-9',
      }),
      expect.objectContaining({
        studentId: 's-1',
        field: 'address',
        oldValue: 'Calle 1',
        newValue: null,
        source: 'STUDENT_PROFILE',
        changedByUserId: 'u-9',
      }),
    ]);
    expect(rows[0].changedAt).toBe(rows[1].changedAt);
    expect(repository.touchDataUpdatedAt).toHaveBeenCalledWith(tx, 's-1', rows[0].changedAt);
  });

  it('acepta changedByUserId null cuando lo hace el sistema', async () => {
    const { service, repository } = setup();
    await service.recordChanges(tx, {
      studentId: 's-1',
      before,
      after: { ...before, phone: '1' },
      fields: ['phone'],
      source: 'IMPORT',
      changedByUserId: null,
    });
    expect(repository.insertChanges.mock.calls[0][1][0]).toMatchObject({ changedByUserId: null });
  });
});

describe('StudentHistoryService.list', () => {
  it('pagina con skip y take, y devuelve total, página y tamaño', async () => {
    const { service, repository } = setup();
    repository.findPage.mockResolvedValue({ rows: [], total: 45 });
    const result = await service.list('s-1', { page: 3, pageSize: 10 });
    expect(repository.findPage).toHaveBeenCalledWith('s-1', 20, 10);
    expect(result).toEqual({ items: [], total: 45, page: 3, pageSize: 10 });
  });

  it('respeta el orden del repositorio y arma el autor de cada cambio', async () => {
    const { service, repository, identities } = setup();
    repository.findPage.mockResolvedValue({
      rows: [
        historyRow('h-3', 'u-student'),
        historyRow('h-2', 'u-admin'),
        historyRow('h-1', null),
        historyRow('h-0', 'u-admin'),
      ],
      total: 4,
    });
    repository.findStudentNamesByUserIds.mockResolvedValue([
      { userId: 'u-student', firstNames: 'Ana Sofía', lastNames: 'Pérez Ruiz' },
    ]);
    identities.findEmailsByUserIds.mockResolvedValue(
      new Map([
        ['u-student', 'ana@example.test'],
        ['u-admin', 'admin@example.test'],
      ]),
    );

    const { items } = await service.list('s-1', { page: 1, pageSize: 20 });

    expect(identities.findEmailsByUserIds).toHaveBeenCalledWith(['u-student', 'u-admin']);
    expect(items.map((item) => item.id)).toEqual(['h-3', 'h-2', 'h-1', 'h-0']);
    expect(items[0]).toEqual({
      id: 'h-3',
      field: 'phone',
      oldValue: null,
      newValue: '300',
      source: 'ADMIN_EDIT',
      changedAt: '2026-12-20T15:00:00.000Z',
      changedBy: { id: 'u-student', displayName: 'Ana Pérez', email: 'ana@example.test' },
    });
    expect(items[1]!.changedBy).toEqual({
      id: 'u-admin',
      displayName: null,
      email: 'admin@example.test',
    });
    expect(items[2]!.changedBy).toBeNull();
  });

  it('deja changedBy en null si la cuenta no tiene correo en public', async () => {
    const { service, repository } = setup();
    repository.findPage.mockResolvedValue({ rows: [historyRow('h-1', 'u-ghost')], total: 1 });
    const { items } = await service.list('s-1', { page: 1, pageSize: 20 });
    expect(items[0]!.changedBy).toBeNull();
  });
});
