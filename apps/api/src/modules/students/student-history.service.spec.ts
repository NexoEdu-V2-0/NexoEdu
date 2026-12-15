import { describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../../generated/tenant/client';
import type { StudentHistoryRepository } from './student-history.repository';
import { StudentHistoryService } from './student-history.service';

const tx = {} as Prisma.TransactionClient;
const before: { phone: string | null; address: string | null } = {
  phone: '300',
  address: 'Calle 1',
};

function setup() {
  const repository = {
    insertChanges: vi.fn().mockResolvedValue(undefined),
    touchDataUpdatedAt: vi.fn().mockResolvedValue(undefined),
  };
  const service = new StudentHistoryService(repository as unknown as StudentHistoryRepository);
  return { service, repository };
}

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
