import { ErrorCode, type CreateStudentRequest } from '@nexoedu/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../core/audit/audit.service';
import type { CatalogService } from '../../core/catalogs/catalog.service';
import type { StudentIdentityService } from './student-identity.service';
import type { StudentInvitationsService } from './student-invitations.service';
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
    create: vi.fn<StudentsRepository['create']>(),
  };
  const catalogs = { assertValid: vi.fn().mockResolvedValue(undefined) };
  const identities = {
    isDocumentTaken: vi.fn().mockResolvedValue(false),
    isEmailTaken: vi.fn().mockResolvedValue(false),
  };
  const audit = { log: vi.fn().mockResolvedValue(undefined) };
  const invitations = { sendAfterCreation: vi.fn().mockResolvedValue(undefined) };
  const service = new StudentsService(
    repository as unknown as StudentsRepository,
    catalogs as unknown as CatalogService,
    identities as unknown as StudentIdentityService,
    audit as unknown as AuditService,
    invitations as unknown as StudentInvitationsService,
  );
  return { service, repository, catalogs, identities, audit, invitations };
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

describe('StudentsService.create', () => {
  const now = new Date('2026-12-15T15:00:00Z');
  const input: CreateStudentRequest = {
    documentTypeCode: 'TI',
    documentNumber: 'PRUEBA123',
    firstNames: 'Ana',
    lastNames: 'Pérez',
    birthDate: '2010-05-10',
    genderCode: 'F',
    email: 'ana@example.test',
    localityId: 1,
    neighborhoodId: 1,
    gradeCode: '11',
    readyToGraduate: true,
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
  });

  afterEach(() => vi.useRealTimers());

  it.each([
    { change: { birthDate: '2022-12-16' }, field: 'birthDate' },
    { change: { birthDate: '2000-12-15' }, field: 'birthDate' },
    { change: { gradeCode: '10' }, field: 'readyToGraduate' },
  ])('responde 400 por $change antes de escribir el estudiante', async ({ change, field }) => {
    const { service, repository, catalogs, audit, invitations } = setup();

    await expect(service.create({ ...input, ...change })).rejects.toMatchObject({
      status: 400,
      response: { code: ErrorCode.VALIDATION_FAILED, details: [{ field }] },
    });
    expect(catalogs.assertValid).not.toHaveBeenCalled();
    expect(repository.create).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
    expect(invitations.sendAfterCreation).not.toHaveBeenCalled();
  });

  it('responde 409 STUDENT_DOCUMENT_TAKEN si el documento ya está registrado', async () => {
    const { service, repository, identities } = setup();
    identities.isDocumentTaken.mockResolvedValue(true);

    await expect(service.create(input)).rejects.toMatchObject({
      status: 409,
      response: {
        code: ErrorCode.STUDENT_DOCUMENT_TAKEN,
        details: [{ field: 'documentNumber' }],
      },
    });
    expect(identities.isDocumentTaken).toHaveBeenCalledWith(input.documentNumber);
    expect(identities.isEmailTaken).not.toHaveBeenCalled();
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('responde 409 EMAIL_TAKEN si el correo ya está registrado', async () => {
    const { service, repository, identities } = setup();
    identities.isEmailTaken.mockResolvedValue(true);

    await expect(service.create(input)).rejects.toMatchObject({
      status: 409,
      response: { code: ErrorCode.EMAIL_TAKEN, details: [{ field: 'email' }] },
    });
    expect(identities.isEmailTaken).toHaveBeenCalledWith(input.email);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it.each([
    { conflict: 'documentNumber', code: ErrorCode.STUDENT_DOCUMENT_TAKEN },
    { conflict: 'email', code: ErrorCode.EMAIL_TAKEN },
  ] as const)(
    'responde 409 cuando la escritura detecta el duplicado en $conflict',
    async ({ conflict, code }) => {
      const { service, repository, audit, invitations } = setup();
      repository.create.mockResolvedValue({ conflict });

      await expect(service.create(input)).rejects.toMatchObject({
        status: 409,
        response: { code, details: [{ field: conflict }] },
      });
      expect(repository.create).toHaveBeenCalledWith(input);
      expect(audit.log).not.toHaveBeenCalled();
      expect(invitations.sendAfterCreation).not.toHaveBeenCalled();
    },
  );

  it('audita el alta y envía la invitación después de confirmar la creación', async () => {
    const { service, repository, catalogs, audit, invitations } = setup();
    repository.create.mockResolvedValue({
      student: {
        ...input,
        id: student.id,
        status: 'ACTIVE',
        birthDate: new Date(input.birthDate),
        phone: null,
        address: null,
        groupName: null,
        readyToGraduate: true,
        graduatedAt: null,
        dataUpdatedAt: now,
      },
      userId: 'user-1',
    });

    await expect(service.create(input)).resolves.toMatchObject({
      id: student.id,
      birthDate: input.birthDate,
      dataUpdatedAt: now.toISOString(),
      freshness: 'GREEN',
    });
    expect(catalogs.assertValid).toHaveBeenCalledWith(input);
    expect(repository.create).toHaveBeenCalledWith(input);
    expect(audit.log).toHaveBeenCalledWith({
      action: 'STUDENT_CREATED',
      entityType: 'student',
      entityId: student.id,
    });
    expect(invitations.sendAfterCreation).toHaveBeenCalledWith('user-1');
    expect(repository.create).toHaveBeenCalledBefore(audit.log);
    expect(audit.log).toHaveBeenCalledBefore(invitations.sendAfterCreation);
  });
});
