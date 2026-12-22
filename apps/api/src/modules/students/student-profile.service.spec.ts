import { StudentStatus } from '@nexoedu/shared';
import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../core/audit/audit.service';
import { StudentProfileService } from './student-profile.service';
import type { StudentsRepository } from './students.repository';

function setup() {
  const repository = { findProfileByUserId: vi.fn<StudentsRepository['findProfileByUserId']>() };
  const audit = { log: vi.fn<AuditService['log']>().mockResolvedValue(undefined) };
  const service = new StudentProfileService(
    repository as unknown as StudentsRepository,
    audit as unknown as AuditService,
  );
  return { service, repository, audit };
}

describe('StudentProfileService', () => {
  it('devuelve las fechas del contrato y rojo si aún no hubo actualización', async () => {
    const { service, repository, audit } = setup();
    repository.findProfileByUserId.mockResolvedValue({
      id: 'student-id',
      status: StudentStatus.ALUMNI,
      documentTypeCode: 'TI',
      documentNumber: '123456789',
      firstNames: 'Estudiante',
      lastNames: 'Prueba',
      birthDate: new Date('2008-01-01'),
      genderCode: 'F',
      email: 'student@example.test',
      phone: null,
      address: null,
      localityId: 1,
      neighborhoodId: 1,
      gradeCode: '11',
      groupName: null,
      readyToGraduate: false,
      graduatedAt: new Date('2025-11-28T22:00:00Z'),
      dataUpdatedAt: null,
      occupationStatus: null,
      occupationPlace: null,
      occupationSince: null,
    });

    await expect(service.findOwnProfile('user-id')).resolves.toMatchObject({
      status: StudentStatus.ALUMNI,
      birthDate: '2008-01-01',
      graduatedAt: '2025-11-28T22:00:00.000Z',
      dataUpdatedAt: null,
      freshness: 'RED',
    });
    expect(repository.findProfileByUserId).toHaveBeenCalledWith('user-id');
    expect(audit.log).toHaveBeenCalledExactlyOnceWith({
      action: 'STUDENT_PROFILE_VIEWED',
      entityType: 'student',
      entityId: 'student-id',
    });
  });

  it('devuelve 404 si no hay perfil para ese usuario en su colegio', async () => {
    const { service, repository, audit } = setup();
    repository.findProfileByUserId.mockResolvedValue(null);

    await expect(service.findOwnProfile('user-id')).rejects.toMatchObject({ status: 404 });
    expect(audit.log).not.toHaveBeenCalled();
  });
});
