import { StudentStatus } from '@nexoedu/shared';
import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../core/audit/audit.service';
import type { StudentHistoryService } from './student-history.service';
import { StudentProfileService } from './student-profile.service';
import type { StudentDetailRow, StudentsRepository } from './students.repository';

/** Perfil de un egresado que nunca ha reportado ocupación. */
const alumni: StudentDetailRow = {
  id: 'student-id',
  userId: 'user-id',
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
  withdrawnAt: null,
  graduatedAt: new Date('2025-11-28T22:00:00Z'),
  dataUpdatedAt: null,
  occupationStatus: null,
  studyPlace: null,
  studySince: null,
  workPlace: null,
  workSince: null,
};

function setup() {
  const repository = {
    findProfileByUserId: vi.fn<StudentsRepository['findProfileByUserId']>(),
    updateOccupation: vi.fn<StudentsRepository['updateOccupation']>(),
  };
  const history = { recordChanges: vi.fn().mockResolvedValue([]) };
  const audit = { log: vi.fn<AuditService['log']>().mockResolvedValue(undefined) };
  const service = new StudentProfileService(
    repository as unknown as StudentsRepository,
    audit as unknown as AuditService,
    history as unknown as StudentHistoryService,
  );
  return { service, repository, audit, history };
}

describe('StudentProfileService', () => {
  it('devuelve las fechas del contrato y rojo si aún no hubo actualización', async () => {
    const { service, repository, audit } = setup();
    repository.findProfileByUserId.mockResolvedValue(alumni);

    await expect(service.findOwnProfile('user-id')).resolves.toMatchObject({
      status: StudentStatus.ALUMNI,
      birthDate: '2008-01-01',
      withdrawnAt: null,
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

describe('StudentProfileService.updateOwnOccupation (HU-35)', () => {
  const working = { status: 'WORKING', workPlace: 'Empresa', workSince: '2026-02-01' } as const;
  const saved = {
    occupationStatus: 'WORKING',
    studyPlace: null,
    studySince: null,
    workPlace: 'Empresa',
    workSince: new Date('2026-02-01'),
  } as const;

  it.each([
    { why: 'no hay perfil', profile: null, input: working, status: 404 },
    {
      why: 'todavía no es egresado',
      profile: { ...alumni, status: StudentStatus.ACTIVE },
      input: working,
      status: 403,
    },
    {
      why: 'manda lugar con NEITHER',
      profile: alumni,
      input: { status: 'NEITHER', place: 'Empresa' },
      status: 400,
    },
  ] as const)('responde $status si $why y no escribe nada', async ({ profile, input, status }) => {
    const { service, repository, audit } = setup();
    repository.findProfileByUserId.mockResolvedValue(profile);

    await expect(service.updateOwnOccupation('user-id', input)).rejects.toMatchObject({ status });
    expect(repository.updateOccupation).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('si no cambia nada devuelve el detalle sin escribir ni auditar', async () => {
    const { service, repository, audit, history } = setup();
    repository.findProfileByUserId.mockResolvedValue({ ...alumni, ...saved });

    await expect(service.updateOwnOccupation('user-id', working)).resolves.toMatchObject({
      occupationStatus: 'WORKING',
      workSince: '2026-02-01',
      occupationSince: '2026-02-01',
    });
    expect(repository.updateOccupation).not.toHaveBeenCalled();
    expect(history.recordChanges).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('guarda el cambio con su historial y audita solo los nombres de los campos', async () => {
    const { service, repository, audit, history } = setup();
    repository.findProfileByUserId.mockResolvedValue(alumni);
    repository.updateOccupation.mockImplementation(async (_id, data, recordHistory) => {
      await recordHistory({} as never);
      return { ...alumni, ...data };
    });

    await expect(service.updateOwnOccupation('user-id', working)).resolves.toMatchObject({
      workPlace: 'Empresa',
      occupationPlace: 'Empresa',
    });
    expect(repository.updateOccupation).toHaveBeenCalledWith(
      'student-id',
      saved,
      expect.any(Function),
    );
    expect(history.recordChanges).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        studentId: 'student-id',
        source: 'STUDENT_PROFILE',
        changedByUserId: 'user-id',
        fields: ['occupationStatus', 'studyPlace', 'studySince', 'workPlace', 'workSince'],
      }),
    );
    expect(audit.log).toHaveBeenCalledExactlyOnceWith({
      action: 'STUDENT_UPDATED',
      entityType: 'student',
      entityId: 'student-id',
      metadata: { fields: ['occupationStatus', 'workPlace', 'workSince'] },
    });
  });
});
