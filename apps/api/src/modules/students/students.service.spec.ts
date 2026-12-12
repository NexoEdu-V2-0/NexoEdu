import { describe, expect, it, vi } from 'vitest';
import type { StudentsRepository } from './students.repository';
import { StudentsService } from './students.service';

const student = {
  id: 's-1',
  firstNames: 'Ana',
  lastNames: 'Pérez',
  gradeCode: '9',
  status: 'ACTIVE' as const,
};

function setup() {
  const repository = {
    findPage: vi.fn().mockResolvedValue({ items: [student], total: 41 }),
    findById: vi.fn().mockResolvedValue(student),
  };
  return { service: new StudentsService(repository as unknown as StudentsRepository), repository };
}

describe('StudentsService', () => {
  it('convierte página y tamaño en skip y take', async () => {
    const { service, repository } = setup();
    const result = await service.list(3, 20);
    expect(repository.findPage).toHaveBeenCalledWith(40, 20);
    expect(result).toEqual({ items: [student], total: 41, page: 3, pageSize: 20 });
  });

  it('devuelve el estudiante si está en el colegio', async () => {
    const { service } = setup();
    await expect(service.findOne('s-1')).resolves.toEqual(student);
  });

  it('responde 404 (no 403) si el estudiante no está en el colegio', async () => {
    const { service, repository } = setup();
    repository.findById.mockResolvedValue(null);
    await expect(service.findOne('s-otro')).rejects.toMatchObject({ status: 404 });
  });
});
