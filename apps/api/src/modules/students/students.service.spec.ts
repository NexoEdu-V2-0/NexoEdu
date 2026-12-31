import { ErrorCode, type CreateStudentRequest } from '@nexoedu/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../core/audit/audit.service';
import type { CatalogService } from '../../core/catalogs/catalog.service';
import { RequestContext } from '../../common/context/request-context';
import type { StudentHistoryService } from './student-history.service';
import type { StudentIdentityService } from './student-identity.service';
import type { StudentInvitationsService } from './student-invitations.service';
import type { StudentsRepository } from './students.repository';
import { StudentsService } from './students.service';

const listRow = {
  id: 's-1',
  userId: 'u-1',
  documentTypeCode: 'TI',
  documentNumber: 'PRUEBA123',
  firstNames: 'Ana',
  lastNames: 'Pérez',
  gradeCode: '9',
  groupName: null,
  status: 'ACTIVE' as const,
  dataUpdatedAt: null,
};

const detailRow = {
  id: 's-1',
  userId: 'u-1',
  firstNames: 'Ana',
  lastNames: 'Pérez',
  gradeCode: '9',
  status: 'ACTIVE' as const,
  documentTypeCode: 'TI',
  documentNumber: 'PRUEBA123',
  birthDate: new Date('2010-05-10'),
  genderCode: 'F',
  email: 'ana@example.test',
  phone: null,
  address: null,
  localityId: 1,
  neighborhoodId: 1,
  groupName: null,
  readyToGraduate: false,
  withdrawnAt: null,
  graduatedAt: null,
  dataUpdatedAt: null,
  occupationStatus: null,
  studyPlace: null,
  studySince: null,
  workPlace: null,
  workSince: null,
};

function setup() {
  const repository = {
    findPage: vi.fn().mockResolvedValue({ items: [listRow], total: 41 }),
    findById: vi.fn().mockResolvedValue(detailRow),
    create: vi.fn<StudentsRepository['create']>(),
    reenroll: vi.fn<StudentsRepository['reenroll']>(),
    // Simula la transacción: corre el historial con un tx falso y devuelve la fila nueva.
    updateAcademic: vi.fn(
      async (_id: string, data: object, recordHistory: (tx: unknown) => Promise<unknown>) => {
        await recordHistory('tx');
        return { ...detailRow, ...data };
      },
    ),
    updatePersonal: vi.fn(
      async (
        _student: object,
        data: object,
        _changed: object,
        recordHistory: (tx: unknown) => Promise<unknown>,
      ): Promise<object> => {
        await recordHistory('tx');
        return { student: { ...detailRow, ...data } };
      },
    ),
    findForGraduation: vi.fn<StudentsRepository['findForGraduation']>().mockResolvedValue([]),
    graduate: vi.fn(
      async (
        ids: string[],
        _graduatedAt: Date,
        recordHistory: (tx: never, graduated: number) => Promise<unknown>,
      ) => {
        await recordHistory('tx' as never, ids.length);
        return ids.length;
      },
    ),
  };
  const catalogs = { assertValid: vi.fn().mockResolvedValue(undefined) };
  const identities = {
    findTakenDocument: vi.fn().mockResolvedValue(undefined),
    findTakenEmails: vi.fn().mockResolvedValue([]),
    isEmailTaken: vi.fn().mockResolvedValue(false),
    findPendingActivation: vi.fn().mockResolvedValue(new Set(['u-1'])),
    findPendingActivationUserIdsInSchool: vi.fn().mockResolvedValue(['u-1', 'u-2']),
  };
  const audit = { log: vi.fn().mockResolvedValue(undefined) };
  const invitations = {
    sendAfterCreation: vi.fn().mockResolvedValue(undefined),
    sendReenrolled: vi.fn().mockResolvedValue(undefined),
  };
  const history = {
    recordChanges: vi.fn().mockResolvedValue([]),
    list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 }),
  };
  const service = new StudentsService(
    repository as unknown as StudentsRepository,
    catalogs as unknown as CatalogService,
    identities as unknown as StudentIdentityService,
    audit as unknown as AuditService,
    invitations as unknown as StudentInvitationsService,
    history as unknown as StudentHistoryService,
  );
  return { service, repository, catalogs, identities, audit, invitations, history };
}

describe('StudentsService', () => {
  it('convierte página y tamaño en skip y take, y sin filtros trae activos y egresados', async () => {
    const { service, repository } = setup();
    const result = await service.list({ page: 3, pageSize: 20 });
    expect(repository.findPage).toHaveBeenCalledWith(
      { search: undefined, grade: undefined, statuses: ['ACTIVE', 'ALUMNI'], updatedAt: undefined },
      40,
      20,
    );
    expect(result).toMatchObject({ total: 41, page: 3, pageSize: 20 });
  });

  it('arma cada fila con semáforo y activación pendiente, sin publicar el userId', async () => {
    const { service, identities } = setup();
    const { items } = await service.list({ page: 1, pageSize: 20 });
    expect(identities.findPendingActivation).toHaveBeenCalledWith(['u-1']);
    expect(items).toEqual([
      {
        id: 's-1',
        documentTypeCode: 'TI',
        documentNumber: 'PRUEBA123',
        firstNames: 'Ana',
        lastNames: 'Pérez',
        gradeCode: '9',
        groupName: null,
        status: 'ACTIVE',
        dataUpdatedAt: null,
        freshness: 'RED',
        pendingActivation: true,
      },
    ]);
  });

  it('pasa los filtros al repositorio; una búsqueda vacía no filtra', async () => {
    const { service, repository } = setup();
    await service.list({
      page: 1,
      pageSize: 20,
      search: '',
      grade: '11',
      status: 'INACTIVE',
      freshness: 'RED',
    });
    expect(repository.findPage).toHaveBeenCalledWith(
      {
        search: undefined,
        grade: '11',
        statuses: ['INACTIVE'],
        updatedAt: expect.objectContaining({ includeNull: true }),
      },
      0,
      20,
    );
  });

  it.each([true, false])(
    'con pendingActivation=%s pide las cuentas pendientes de la institución y filtra con ellas',
    async (pendingActivation) => {
      vi.spyOn(RequestContext, 'getTenantOrThrow').mockReturnValue({
        id: 'school-1',
        schemaName: 'tenant_000000000000',
        accessMode: 'NORMAL',
      });
      const { service, repository, identities } = setup();

      await service.list({ page: 1, pageSize: 20, grade: '11', pendingActivation });

      expect(identities.findPendingActivationUserIdsInSchool).toHaveBeenCalledExactlyOnceWith(
        'school-1',
      );
      expect(repository.findPage).toHaveBeenCalledWith(
        expect.objectContaining({
          grade: '11',
          pendingActivation: { userIds: ['u-1', 'u-2'], include: pendingActivation },
        }),
        0,
        20,
      );
    },
  );

  it('sin pendingActivation no consulta las cuentas pendientes de la institución', async () => {
    const { service, identities } = setup();
    await service.list({ page: 1, pageSize: 20 });
    expect(identities.findPendingActivationUserIdsInSchool).not.toHaveBeenCalled();
  });

  it('devuelve el detalle y lo deja en la auditoría solo con el id', async () => {
    const { service, audit } = setup();
    await expect(service.findOne('s-1')).resolves.toMatchObject({
      id: 's-1',
      birthDate: '2010-05-10',
      email: 'ana@example.test',
      freshness: 'RED',
    });
    expect(audit.log).toHaveBeenCalledWith({
      action: 'STUDENT_VIEWED',
      entityType: 'student',
      entityId: 's-1',
    });
  });

  it('responde 404 (no 403) si el estudiante no está en la institución y no audita', async () => {
    const { service, repository, audit } = setup();
    repository.findById.mockResolvedValue(null);
    await expect(service.findOne('s-otro')).rejects.toMatchObject({ status: 404 });
    expect(audit.log).not.toHaveBeenCalled();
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
    vi.spyOn(RequestContext, 'getTenantOrThrow').mockReturnValue({
      id: 'school-1',
      schemaName: 'tenant_000000000000',
      accessMode: 'NORMAL',
    });
    vi.spyOn(RequestContext, 'getUserOrThrow').mockReturnValue({
      id: 'admin-1',
      role: 'INSTITUTION_ADMIN',
      tenantId: 'school-1',
      sessionId: 'session-1',
    });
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

  it.each([
    { tenantId: 'school-1', message: 'Ya existe un estudiante con ese documento.' },
    { tenantId: 'school-2', message: expect.stringContaining('activo en otra institución') },
  ])('responde 409 si el documento sigue ocupado en $tenantId', async ({ tenantId, message }) => {
    const { service, repository, identities } = setup();
    identities.findTakenDocument.mockResolvedValue({
      documentNumber: input.documentNumber,
      tenantId,
      userId: 'user-9',
    });

    await expect(service.create(input)).rejects.toMatchObject({
      status: 409,
      response: {
        code: ErrorCode.STUDENT_DOCUMENT_TAKEN,
        message,
        details: [{ field: 'documentNumber' }],
      },
    });
    expect(repository.create).not.toHaveBeenCalled();
    expect(repository.reenroll).not.toHaveBeenCalled();
  });

  describe('con el documento de un retirado', () => {
    const released = {
      documentNumber: input.documentNumber,
      tenantId: 'school-2',
      userId: 'user-9',
      released: {
        documentTypeCode: input.documentTypeCode,
        birthDate: input.birthDate,
        accountEmail: 'cuenta@example.test',
        pendingActivation: false,
      },
    };

    it('lo matricula con su mismo usuario y le avisa al correo con el que entra', async () => {
      const { service, repository, identities, audit, invitations } = setup();
      identities.findTakenDocument.mockResolvedValue(released);
      repository.reenroll.mockResolvedValue({ student: detailRow });

      await service.create(input);

      expect(repository.reenroll).toHaveBeenCalledWith(input, released, 'admin-1');
      expect(repository.create).not.toHaveBeenCalled();
      expect(audit.log).toHaveBeenCalledWith({
        action: 'STUDENT_REENROLLED',
        entityType: 'student',
        entityId: detailRow.id,
      });
      expect(invitations.sendReenrolled).toHaveBeenCalledWith('cuenta@example.test');
      expect(invitations.sendAfterCreation).not.toHaveBeenCalled();
    });

    it('si nunca activó la cuenta, le manda la invitación', async () => {
      const { service, repository, identities, invitations } = setup();
      identities.findTakenDocument.mockResolvedValue({
        ...released,
        released: { ...released.released, pendingActivation: true },
      });
      repository.reenroll.mockResolvedValue({ student: detailRow });

      await service.create(input);

      expect(invitations.sendAfterCreation).toHaveBeenCalledWith('user-9');
      expect(invitations.sendReenrolled).not.toHaveBeenCalled();
    });

    it.each([{ birthDate: '2009-01-01' }, { documentTypeCode: 'CC' }])(
      'responde 400 si no parece la misma persona ($birthDate$documentTypeCode)',
      async (change) => {
        const { service, repository, identities } = setup();
        identities.findTakenDocument.mockResolvedValue({
          ...released,
          released: { ...released.released, ...change },
        });

        await expect(service.create(input)).rejects.toMatchObject({
          status: 400,
          response: { code: ErrorCode.VALIDATION_FAILED, details: [{ field: 'documentNumber' }] },
        });
        expect(repository.reenroll).not.toHaveBeenCalled();
      },
    );

    it('acepta el correo de su propia cuenta y rechaza el de otra persona', async () => {
      const { service, repository, identities } = setup();
      identities.findTakenDocument.mockResolvedValue(released);
      repository.reenroll.mockResolvedValue({ student: detailRow });

      identities.findTakenEmails.mockResolvedValue([{ email: input.email, userId: 'user-9' }]);
      await expect(service.create(input)).resolves.toBeDefined();

      identities.findTakenEmails.mockResolvedValue([{ email: input.email, userId: 'user-5' }]);
      await expect(service.create(input)).rejects.toMatchObject({
        status: 409,
        response: { code: ErrorCode.EMAIL_TAKEN },
      });
    });

    it('responde 409 si otra institución lo matriculó al mismo tiempo', async () => {
      const { service, repository, identities, audit } = setup();
      identities.findTakenDocument.mockResolvedValue(released);
      repository.reenroll.mockResolvedValue({ conflict: 'documentNumber' });

      await expect(service.create(input)).rejects.toMatchObject({ status: 409 });
      expect(audit.log).not.toHaveBeenCalled();
    });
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
        id: detailRow.id,
        userId: detailRow.userId,
        status: 'ACTIVE',
        birthDate: new Date(input.birthDate),
        phone: null,
        address: null,
        groupName: null,
        readyToGraduate: true,
        withdrawnAt: null,
        graduatedAt: null,
        dataUpdatedAt: now,
        occupationStatus: null,
        studyPlace: null,
        studySince: null,
        workPlace: null,
        workSince: null,
      },
      userId: 'user-1',
    });

    await expect(service.create(input)).resolves.toMatchObject({
      id: detailRow.id,
      birthDate: input.birthDate,
      dataUpdatedAt: now.toISOString(),
      freshness: 'GREEN',
    });
    expect(catalogs.assertValid).toHaveBeenCalledWith(input);
    expect(repository.create).toHaveBeenCalledWith(input);
    expect(audit.log).toHaveBeenCalledWith({
      action: 'STUDENT_CREATED',
      entityType: 'student',
      entityId: detailRow.id,
    });
    expect(invitations.sendAfterCreation).toHaveBeenCalledWith('user-1');
    expect(repository.create).toHaveBeenCalledBefore(audit.log);
    expect(audit.log).toHaveBeenCalledBefore(invitations.sendAfterCreation);
  });
});

describe('StudentsService.updateAcademic', () => {
  beforeEach(() => {
    vi.spyOn(RequestContext, 'getUserOrThrow').mockReturnValue({
      id: 'admin-1',
      role: 'INSTITUTION_ADMIN',
      tenantId: 'school-1',
      sessionId: 'session-1',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('guarda el cambio con su historial y audita solo los nombres de los campos', async () => {
    const { service, repository, history, audit, catalogs } = setup();

    const result = await service.updateAcademic('s-1', { gradeCode: '10', groupName: '10B' });

    expect(catalogs.assertValid).toHaveBeenCalledWith({ gradeCode: '10' });
    const after = { gradeCode: '10', status: 'ACTIVE', groupName: '10B', readyToGraduate: false };
    expect(repository.updateAcademic).toHaveBeenCalledWith('s-1', after, expect.any(Function));
    expect(history.recordChanges).toHaveBeenCalledWith('tx', {
      studentId: 's-1',
      before: { gradeCode: '9', status: 'ACTIVE', groupName: null, readyToGraduate: false },
      after,
      fields: ['gradeCode', 'status', 'groupName', 'readyToGraduate'],
      source: 'ADMIN_EDIT',
      changedByUserId: 'admin-1',
    });
    expect(audit.log).toHaveBeenCalledWith({
      action: 'STUDENT_UPDATED',
      entityType: 'student',
      entityId: 's-1',
      metadata: { fields: ['gradeCode', 'groupName'] },
    });
    expect(result).toMatchObject({ gradeCode: '10', groupName: '10B' });
  });

  it('si nada cambió responde el detalle sin escribir ni auditar', async () => {
    const { service, repository, audit } = setup();
    await expect(service.updateAcademic('s-1', { gradeCode: '9' })).resolves.toMatchObject({
      gradeCode: '9',
    });
    expect(repository.updateAcademic).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('un cuerpo vacío es 400 sin ir a la base', async () => {
    const { service, repository } = setup();
    await expect(service.updateAcademic('s-1', {})).rejects.toMatchObject({ status: 400 });
    expect(repository.findById).not.toHaveBeenCalled();
  });

  it('responde 404 si el estudiante no es de la institución', async () => {
    const { service, repository } = setup();
    repository.findById.mockResolvedValue(null);
    await expect(service.updateAcademic('s-otro', { gradeCode: '10' })).rejects.toMatchObject({
      status: 404,
    });
    expect(repository.updateAcademic).not.toHaveBeenCalled();
  });

  it('rompe una regla académica: 400 con el campo y sin escribir', async () => {
    const { service, repository } = setup();
    await expect(service.updateAcademic('s-1', { status: 'ALUMNI' })).rejects.toMatchObject({
      status: 400,
      response: { code: ErrorCode.VALIDATION_FAILED, details: [{ field: 'status' }] },
    });
    expect(repository.updateAcademic).not.toHaveBeenCalled();
  });
});

describe('StudentsService.updatePersonal', () => {
  beforeEach(() => {
    vi.spyOn(RequestContext, 'getUserOrThrow').mockReturnValue({
      id: 'admin-1',
      role: 'INSTITUTION_ADMIN',
      tenantId: 'school-1',
      sessionId: 'session-1',
    });
    vi.spyOn(RequestContext, 'getTenantOrThrow').mockReturnValue({
      id: 'school-1',
      schemaName: 'tenant_000000000000',
      accessMode: 'NORMAL',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('guarda solo lo que cambió y audita los nombres de los campos, sin valores', async () => {
    const { service, repository, history, audit, invitations } = setup();
    await service.updatePersonal('s-1', { firstNames: 'Ana María', lastNames: 'Pérez' });

    expect(repository.updatePersonal).toHaveBeenCalledWith(
      detailRow,
      expect.objectContaining({ firstNames: 'Ana María', documentNumber: 'PRUEBA123' }),
      { document: false, email: false },
      expect.any(Function),
    );
    expect(history.recordChanges).toHaveBeenCalledWith(
      'tx',
      expect.objectContaining({ source: 'ADMIN_EDIT', changedByUserId: 'admin-1' }),
    );
    expect(audit.log).toHaveBeenCalledWith({
      action: 'STUDENT_UPDATED',
      entityType: 'student',
      entityId: 's-1',
      metadata: { fields: ['firstNames'] },
    });
    expect(invitations.sendAfterCreation).not.toHaveBeenCalled();
  });

  it('si nada cambió no escribe ni audita', async () => {
    const { service, repository, audit } = setup();
    await service.updatePersonal('s-1', { firstNames: 'Ana', birthDate: '2010-05-10' });
    expect(repository.updatePersonal).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('al corregir el correo de una cuenta sin activar envía otra invitación', async () => {
    const { service, repository, invitations } = setup();
    await service.updatePersonal('s-1', { email: 'nuevo@example.test' });
    expect(repository.updatePersonal.mock.calls[0]?.[2]).toEqual({ document: false, email: true });
    expect(invitations.sendAfterCreation).toHaveBeenCalledWith('u-1');
  });

  it('rechaza el correo si la cuenta ya está activa, aunque se active a última hora', async () => {
    const { service, repository, identities, invitations } = setup();
    const locked = { status: 400, response: { details: [{ field: 'email' }] } };

    identities.findPendingActivation.mockResolvedValueOnce(new Set());
    await expect(
      service.updatePersonal('s-1', { email: 'nuevo@example.test' }),
    ).rejects.toMatchObject(locked);
    expect(repository.updatePersonal).not.toHaveBeenCalled();

    repository.updatePersonal.mockResolvedValueOnce({ conflict: 'emailLocked' });
    await expect(
      service.updatePersonal('s-1', { email: 'nuevo@example.test' }),
    ).rejects.toMatchObject(locked);
    expect(invitations.sendAfterCreation).not.toHaveBeenCalled();
  });

  it('responde 409 si el documento es de otra persona', async () => {
    const { service, repository, identities } = setup();
    const taken = { status: 409, response: { code: ErrorCode.STUDENT_DOCUMENT_TAKEN } };

    identities.findTakenDocument.mockResolvedValueOnce({ userId: 'otro' });
    await expect(service.updatePersonal('s-1', { documentNumber: 'X1' })).rejects.toMatchObject(
      taken,
    );
    expect(repository.updatePersonal).not.toHaveBeenCalled();

    // Lo registraron entre la revisión y la escritura.
    repository.updatePersonal.mockResolvedValueOnce({ conflict: 'documentNumber' });
    await expect(service.updatePersonal('s-1', { documentNumber: 'X1' })).rejects.toMatchObject(
      taken,
    );
  });

  it('un retirado es 400, uno que no está en el colegio 404 y un cuerpo vacío 400', async () => {
    const { service, repository } = setup();
    await expect(service.updatePersonal('s-1', {})).rejects.toMatchObject({ status: 400 });

    repository.findById.mockResolvedValueOnce({ ...detailRow, withdrawnAt: new Date() } as never);
    await expect(service.updatePersonal('s-1', { firstNames: 'Eva' })).rejects.toMatchObject({
      status: 400,
    });
    repository.findById.mockResolvedValueOnce(null);
    await expect(service.updatePersonal('s-1', { firstNames: 'Eva' })).rejects.toMatchObject({
      status: 404,
    });
    expect(repository.updatePersonal).not.toHaveBeenCalled();
  });
});

describe('StudentsService.history', () => {
  it('responde 404 sin leer el historial si el estudiante no está en la institución', async () => {
    const { service, repository, history } = setup();
    repository.findById.mockResolvedValue(null);
    await expect(service.history('s-9', { page: 1, pageSize: 20 })).rejects.toMatchObject({
      status: 404,
      response: { code: ErrorCode.NOT_FOUND },
    });
    expect(history.list).not.toHaveBeenCalled();
  });

  it('delega la consulta y no deja auditoría', async () => {
    const { service, history, audit } = setup();
    await service.history('s-1', { page: 2, pageSize: 5 });
    expect(history.list).toHaveBeenCalledWith('s-1', { page: 2, pageSize: 5 });
    expect(audit.log).not.toHaveBeenCalled();
  });
});

describe('StudentsService.graduate', () => {
  const ready = { status: 'ACTIVE' as const, gradeCode: '11', readyToGraduate: true };

  beforeEach(() => {
    vi.spyOn(RequestContext, 'getUserOrThrow').mockReturnValue({
      id: 'admin-1',
      role: 'INSTITUTION_ADMIN',
      tenantId: 'school-1',
      sessionId: 'session-1',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('si todos se saltan no escribe ni audita', async () => {
    const { service, repository, history, audit } = setup();
    repository.findForGraduation.mockResolvedValue([{ id: 's-1', ...ready, gradeCode: '10' }]);

    await expect(service.graduate({ studentIds: ['s-1', 's-2'] })).resolves.toEqual({
      graduated: 0,
      skipped: [
        { studentId: 's-1', reason: 'NOT_GRADE_11' },
        { studentId: 's-2', reason: 'NOT_FOUND' },
      ],
    });
    expect(repository.graduate).not.toHaveBeenCalled();
    expect(history.recordChanges).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('gradúa a los válidos, deja historial de cada uno y audita solo conteos', async () => {
    const { service, repository, history, audit } = setup();
    repository.findForGraduation.mockResolvedValue([
      { id: 's-1', ...ready },
      { id: 's-2', ...ready, status: 'ALUMNI' },
      { id: 's-3', ...ready },
    ]);

    await expect(service.graduate({ studentIds: ['s-1', 's-2', 's-3'] })).resolves.toEqual({
      graduated: 2,
      skipped: [{ studentId: 's-2', reason: 'ALREADY_ALUMNI' }],
    });

    expect(repository.graduate).toHaveBeenCalledWith(
      ['s-1', 's-3'],
      expect.any(Date),
      expect.any(Function),
    );
    const graduatedAt = repository.graduate.mock.calls[0][1];
    expect(history.recordChanges).toHaveBeenCalledTimes(2);
    for (const studentId of ['s-1', 's-3']) {
      expect(history.recordChanges).toHaveBeenCalledWith('tx', {
        studentId,
        before: { status: 'ACTIVE', graduatedAt: null },
        after: { status: 'ALUMNI', graduatedAt },
        fields: ['status', 'graduatedAt'],
        source: 'ADMIN_EDIT',
        changedByUserId: 'admin-1',
      });
    }
    expect(audit.log).toHaveBeenCalledWith({
      action: 'STUDENTS_GRADUATED',
      entityType: 'student',
      metadata: { graduated: 2, skipped: 1 },
    });
  });

  it('si alguien cambió antes de escribir responde 409 sin historial ni auditoría', async () => {
    const { service, repository, history, audit } = setup();
    repository.findForGraduation.mockResolvedValue([{ id: 's-1', ...ready }]);
    repository.graduate.mockImplementation(async (_ids, _graduatedAt, recordHistory) => {
      await recordHistory('tx' as never, 0);
      return 0;
    });

    await expect(service.graduate({ studentIds: ['s-1'] })).rejects.toMatchObject({
      status: 409,
      response: { code: ErrorCode.CONFLICT },
    });
    expect(history.recordChanges).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });
});
