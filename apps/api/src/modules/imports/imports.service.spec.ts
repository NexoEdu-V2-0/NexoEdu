import ExcelJS from 'exceljs';
import { ErrorCode, IMPORT_COLUMNS } from '@nexoedu/shared';
import { describe, expect, it, vi } from 'vitest';
import { runWithRequestContext } from '../../common/context/request-context';
import type { AuditService } from '../../core/audit/audit.service';
import type { MailService } from '../../infrastructure/mail/mail.service';
import type { PublicIdentityWriter } from '../students/public-identity.writer';
import type { StudentHistoryService } from '../students/student-history.service';
import type { CatalogService } from '../../core/catalogs/catalog.service';
import type { StudentIdentityService } from '../students/student-identity.service';
import type { StudentInvitationsService } from '../students/student-invitations.service';
import type { StudentReenrollmentWriter } from '../students/student-reenrollment.writer';
import type { ImportInvitationsRepository } from './import-invitations.repository';
import type { ImportInvitationsService } from './import-invitations.service';
import type { ImportJobsQueue } from './import-jobs.queue';
import { ImportsService } from './imports.service';
import type { NotificationsService } from '../notifications/notifications.service';
import type { ImportBatchRow } from './imports.mapper';
import type { ImportsRepository } from './imports.repository';

const TX = { name: 'tx' };
const TENANT_ID = 'tenant-1';
const USER_ID = 'user-1';

/** Lote que "devuelve" el repositorio simulado. */
const savedBatch = (status: 'VALID' | 'INVALID', extra: Partial<ImportBatchRow> = {}) =>
  ({
    id: '11111111-aaaa-bbbb-cccc-222222222222',
    fileName: 'estudiantes.csv',
    status,
    totalRows: 0,
    errorCount: 0,
    newCount: 0,
    updateCount: 0,
    importedCount: 0,
    unchangedCount: null,
    uploadedByUserId: USER_ID,
    createdAt: new Date('2026-12-15T10:00:00Z'),
    finishedAt: new Date('2026-12-15T10:00:01Z'),
    invitationsSent: null,
    invitationsSentAt: null,
    progress: 100,
    failureReason: null,
    ...extra,
  }) satisfies ImportBatchRow;

function setup() {
  const catalogs = {
    getAll: vi.fn().mockResolvedValue({
      documentTypes: [{ code: 'TI', name: 'Tarjeta de identidad' }],
      genders: [{ code: 'F', name: 'Femenino' }],
      grades: [{ code: '11', name: 'Undécimo' }],
      localities: [{ id: 1, code: 'SO', name: 'Suroccidente' }],
      neighborhoods: [{ id: 1, localityId: 1, name: 'Alfonso López', code: 'AL' }],
    }),
  };
  const identities = {
    findTakenDocuments: vi.fn().mockResolvedValue([]),
    findTakenEmails: vi.fn().mockResolvedValue([]),
    findEmailsByUserIds: vi
      .fn()
      .mockImplementation(
        async (ids: string[]) => new Map(ids.map((id) => [id, 'admin@example.test'])),
      ),
  };
  const repository = {
    createInvalidBatch: vi.fn().mockImplementation(async () => savedBatch('INVALID')),
    createValidBatch: vi.fn().mockImplementation(async () => savedBatch('VALID')),
    findPage: vi.fn(),
    findById: vi.fn(),
    findErrors: vi.fn().mockResolvedValue([]),
    claimForConfirmation: vi.fn().mockResolvedValue(true),
    findRows: vi.fn().mockResolvedValue([]),
    transaction: vi.fn().mockImplementation((work: (tx: unknown) => Promise<unknown>) => work(TX)),
    createStudents: vi.fn().mockResolvedValue(undefined),
    findStudentsByDocuments: vi.fn().mockResolvedValue([]),
    updateStudent: vi.fn().mockResolvedValue(undefined),
    completeBatch: vi.fn().mockResolvedValue(true),
    markConflict: vi.fn().mockResolvedValue(undefined),
    markWorkerError: vi.fn().mockResolvedValue(undefined),
    createValidatingBatch: vi
      .fn()
      .mockImplementation(async () => savedBatch('VALID', { status: 'VALIDATING', progress: 0 })),
    findFile: vi.fn().mockResolvedValue(null),
    finishValidation: vi.fn().mockResolvedValue(true),
    saveProgress: vi.fn().mockResolvedValue(undefined),
    claimForRetry: vi.fn().mockResolvedValue(null),
  };
  const identityWriter = {
    createManyStudentIdentities: vi
      .fn()
      .mockImplementation(async (_tx: unknown, inputs: unknown[]) =>
        inputs.map((_, index) => ({ userId: `account-${index}` })),
      ),
  };
  const reenrollment = { reenroll: vi.fn().mockResolvedValue('student-9') };
  const studentInvitations = { sendReenrolled: vi.fn().mockResolvedValue(undefined) };
  const history = { recordChanges: vi.fn().mockResolvedValue([]) };
  const invitations = {
    countByBatch: vi.fn().mockResolvedValue(new Map()),
    send: vi.fn().mockResolvedValue(undefined),
    retry: vi.fn().mockResolvedValue(2),
  };
  const invitationRows = { createPending: vi.fn().mockResolvedValue(undefined) };
  const notifications = { notify: vi.fn().mockResolvedValue(undefined) };
  const audit = { log: vi.fn().mockResolvedValue(undefined) };
  const mail = {
    getRemainingToday: vi.fn().mockResolvedValue(null),
  };
  // Por defecto sin Redis, como en local y en las e2e.
  const jobs = {
    isEnabled: vi.fn().mockReturnValue(false),
    enqueue: vi.fn().mockResolvedValue(undefined),
    hasLiveJob: vi.fn().mockResolvedValue(false),
  };
  const service = new ImportsService(
    catalogs as unknown as CatalogService,
    identities as unknown as StudentIdentityService,
    repository as unknown as ImportsRepository,
    identityWriter as unknown as PublicIdentityWriter,
    reenrollment as unknown as StudentReenrollmentWriter,
    studentInvitations as unknown as StudentInvitationsService,
    history as unknown as StudentHistoryService,
    invitations as unknown as ImportInvitationsService,
    invitationRows as unknown as ImportInvitationsRepository,
    notifications as unknown as NotificationsService,
    audit as unknown as AuditService,
    mail as unknown as MailService,
    jobs as unknown as ImportJobsQueue,
  );
  return {
    service,
    catalogs,
    identities,
    repository,
    identityWriter,
    reenrollment,
    studentInvitations,
    history,
    invitations,
    invitationRows,
    notifications,
    audit,
    mail,
    jobs,
  };
}

/** Una fila válida de la plantilla, por clave de columna. */
const validValues = (n: number, extra: Record<string, string> = {}): Record<string, string> => ({
  documentType: 'TI',
  documentNumber: `10000000${n}`,
  firstNames: 'Prueba',
  lastNames: `Estudiante ${n}`,
  birthDate: '2010-05-03',
  gender: 'F',
  email: `prueba${n}@example.test`,
  phone: '',
  address: '',
  locality: 'Suroccidente',
  neighborhood: 'Alfonso López',
  grade: '11',
  group: '',
  readyToGraduate: 'NO',
  ...extra,
});

/** Arma un CSV con los encabezados de la plantilla y las filas indicadas. */
function csvFile(rows: Record<string, string>[], name = 'estudiantes.csv') {
  const header = IMPORT_COLUMNS.map((column) => column.header).join(',');
  const lines = rows.map((row) => IMPORT_COLUMNS.map((column) => row[column.key] ?? '').join(','));
  const buffer = Buffer.from([header, ...lines].join('\n'), 'utf8');
  return { originalname: name, buffer, size: buffer.length };
}

/** Corre el servicio con un colegio y un usuario en el contexto de la petición. */
function inRequest<T>(callback: () => Promise<T>): Promise<T> {
  return runWithRequestContext(
    {
      correlationId: 'test',
      ip: '127.0.0.1',
      user: { id: USER_ID, role: 'INSTITUTION_ADMIN', tenantId: TENANT_ID, sessionId: 's' },
      tenant: { id: TENANT_ID, schemaName: 'tenant_000000000000', accessMode: 'NORMAL' },
    },
    callback,
  );
}

async function rejection(promise: Promise<unknown>) {
  const error = (await promise.catch((e: unknown) => e)) as {
    getStatus?: () => number;
    getResponse?: () => { code: string; details?: unknown; message: string };
  };
  return { status: error.getStatus?.(), body: error.getResponse?.() };
}

describe('ImportsService.validateUpload', () => {
  it('rechaza un archivo que no es xlsx ni csv de verdad con FILE_TYPE_NOT_ALLOWED', async () => {
    const { service, repository } = setup();
    const file = { originalname: 'falso.xlsx', buffer: Buffer.from('solo texto'), size: 10 };
    const { status, body } = await rejection(inRequest(() => service.validateUpload(file)));
    expect(status).toBe(400);
    expect(body?.code).toBe(ErrorCode.FILE_TYPE_NOT_ALLOWED);
    expect(repository.createInvalidBatch).not.toHaveBeenCalled();
  });

  it('rechaza encabezados distintos a la plantilla con los problemas en details', async () => {
    const { service } = setup();
    const buffer = Buffer.from('nombre,documento\nAna,123\n');
    const file = { originalname: 'otro.csv', buffer, size: buffer.length };
    const { status, body } = await rejection(inRequest(() => service.validateUpload(file)));
    expect(status).toBe(400);
    expect(body?.code).toBe(ErrorCode.IMPORT_INVALID_TEMPLATE);
    expect(body?.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ message: expect.stringContaining('Faltan') }),
      ]),
    );
  });

  it('rechaza un archivo sin estudiantes con VALIDATION_FAILED', async () => {
    const { service } = setup();
    const { status, body } = await rejection(inRequest(() => service.validateUpload(csvFile([]))));
    expect(status).toBe(400);
    expect(body).toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
      message: 'El archivo no tiene estudiantes.',
    });
  });

  it('rechaza más filas que IMPORT_MAX_ROWS antes de validar nada', async () => {
    vi.stubEnv('IMPORT_MAX_ROWS', '2');
    try {
      const { service, catalogs, identities } = setup();
      const file = csvFile([validValues(1), validValues(2), validValues(3)]);
      const { status, body } = await rejection(inRequest(() => service.validateUpload(file)));
      expect(status).toBe(400);
      expect(body?.code).toBe(ErrorCode.IMPORT_TOO_MANY_ROWS);
      expect(catalogs.getAll).not.toHaveBeenCalled();
      expect(identities.findTakenDocuments).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('deja un lote VALID con filas CREATE y UPDATE y sus contadores', async () => {
    const { service, identities, repository } = setup();
    // La fila 3 es de un estudiante que ya está en ESTE colegio: se actualiza (ADR 0014).
    identities.findTakenDocuments.mockResolvedValue([
      { documentNumber: '100000002', tenantId: TENANT_ID, userId: 'u-existing' },
    ]);
    identities.findTakenEmails.mockResolvedValue([
      { email: 'prueba2@example.test', userId: 'u-existing' },
    ]);

    const file = csvFile([validValues(1), validValues(2)]);
    const detail = await inRequest(() => service.validateUpload(file));

    expect(detail.status).toBe('VALID');
    expect(repository.createInvalidBatch).not.toHaveBeenCalled();
    const [batch, rows] = repository.createValidBatch.mock.calls[0];
    expect(batch).toMatchObject({
      fileName: 'estudiantes.csv',
      totalRows: 2,
      newCount: 1,
      updateCount: 1,
      uploadedByUserId: USER_ID,
    });
    expect(batch.fileSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(batch.finishedAt).toBeInstanceOf(Date);
    expect(rows.map((r: { rowNumber: number; action: string }) => [r.rowNumber, r.action])).toEqual(
      [
        [2, 'CREATE'],
        [3, 'UPDATE'],
      ],
    );
  });

  it('consulta documentos y correos una sola vez, sin vacíos ni repetidos', async () => {
    const { service, identities } = setup();
    const file = csvFile([
      validValues(1),
      validValues(2, { documentNumber: '', email: '' }),
      validValues(3, { documentNumber: '100000001' }),
    ]);
    await inRequest(() => service.validateUpload(file));
    expect(identities.findTakenDocuments).toHaveBeenCalledOnce();
    expect(identities.findTakenDocuments).toHaveBeenCalledWith(['100000001']);
    expect(identities.findTakenEmails).toHaveBeenCalledOnce();
    expect(identities.findTakenEmails).toHaveBeenCalledWith([
      'prueba1@example.test',
      'prueba3@example.test',
    ]);
  });

  it('no guarda el campo auxiliar invalidReadyToGraduate en los datos de la fila', async () => {
    const { service, repository } = setup();
    await inRequest(() => service.validateUpload(csvFile([validValues(1)])));
    const [, rows] = repository.createValidBatch.mock.calls[0];
    expect(rows[0].data).not.toHaveProperty('invalidReadyToGraduate');
    // Sí guarda los ids del catálogo ya resueltos.
    expect(rows[0].data).toMatchObject({
      documentNumber: '100000001',
      localityId: 1,
      neighborhoodId: 1,
      readyToGraduate: false,
    });
  });

  it('deja un lote INVALID con los errores ordenados y sin guardar ninguna fila', async () => {
    const { service, identities, repository } = setup();
    identities.findTakenDocuments.mockResolvedValue([
      { documentNumber: '100000003', tenantId: 'otro-colegio', userId: 'u-other' },
    ]);
    const file = csvFile([
      validValues(1, { grade: '99' }),
      validValues(2),
      validValues(3),
      // Repite el documento de la fila 2 (la primera que lo usa).
      validValues(4, { documentNumber: '100000002' }),
    ]);

    const detail = await inRequest(() => service.validateUpload(file));

    expect(detail.status).toBe('INVALID');
    expect(repository.createValidBatch).not.toHaveBeenCalled();
    const [batch, errors] = repository.createInvalidBatch.mock.calls[0];
    expect(batch).toMatchObject({ totalRows: 4 });
    // Un lote INVALID no cuenta filas nuevas ni actualizadas.
    expect(batch).not.toHaveProperty('newCount');
    expect(batch).not.toHaveProperty('updateCount');
    expect(errors.map((e: { rowNumber: number; code: string }) => [e.rowNumber, e.code])).toEqual([
      [2, 'NOT_IN_CATALOG'],
      [4, 'DOCUMENT_IN_OTHER_SCHOOL'],
      [5, 'DUPLICATE_IN_FILE'],
    ]);
    expect(detail.errors).toHaveLength(3);
    expect(detail.newCount).toBe(0);
    expect(detail.updateCount).toBe(0);
  });
});

describe('ImportsService historial', () => {
  it('lista con total, fechas ISO y el correo de quien subió cada lote', async () => {
    const { service, repository } = setup();
    repository.findPage.mockResolvedValue({ items: [savedBatch('VALID')], total: 7 });
    const page = await service.list({ page: 2, pageSize: 1 });
    expect(repository.findPage).toHaveBeenCalledWith({
      page: 2,
      pageSize: 1,
      search: undefined,
      status: undefined,
      sort: { field: 'createdAt', direction: 'desc' },
    });
    expect(page).toMatchObject({ total: 7, page: 2, pageSize: 1 });
    expect(page.items[0]).toMatchObject({
      createdAt: '2026-12-15T10:00:00.000Z',
      validatedAt: '2026-12-15T10:00:00.000Z',
      uploadedByEmail: 'admin@example.test',
      invitationsPending: null,
      invitationsSent: null,
    });
  });

  it('pasa la búsqueda, el estado y el orden al repositorio', async () => {
    const { service, repository } = setup();
    repository.findPage.mockResolvedValue({ items: [], total: 0 });
    await service.list({
      page: 1,
      pageSize: 20,
      search: 'notas',
      status: 'INVALID',
      sort: 'fileName',
    });
    expect(repository.findPage).toHaveBeenCalledWith({
      page: 1,
      pageSize: 20,
      search: 'notas',
      status: 'INVALID',
      sort: { field: 'fileName', direction: 'asc' },
    });
  });

  it('el detalle de un lote VALID trae el pronóstico de invitaciones con el cupo del día', async () => {
    const { service, repository, mail } = setup();
    repository.findById.mockResolvedValue(savedBatch('VALID', { newCount: 500 }));
    mail.getRemainingToday.mockResolvedValue(120);
    const detail = await service.getDetail(BATCH_ID);
    expect(detail.invitationsForecast).toEqual({ today: 120, later: 380 });
    expect(detail.uploadedByEmail).toBe('admin@example.test');
  });

  it('el detalle de un lote que no es VALID no trae pronóstico', async () => {
    const { service, repository, mail } = setup();
    repository.findById.mockResolvedValue(savedBatch('INVALID'));
    const detail = await service.getDetail(BATCH_ID);
    expect(detail.invitationsForecast).toBeNull();
    expect(mail.getRemainingToday).not.toHaveBeenCalled();
  });

  it('si Redis no responde, el pronóstico se hace sin tope', async () => {
    const { service, repository, mail } = setup();
    repository.findById.mockResolvedValue(savedBatch('VALID', { newCount: 30 }));
    mail.getRemainingToday.mockRejectedValue(new Error('redis caído'));
    const detail = await service.getDetail(BATCH_ID);
    expect(detail.invitationsForecast).toEqual({ today: 30, later: 0 });
  });

  it('getDetail y getErrorsXlsx responden 404 si el lote no existe', async () => {
    const { service, repository } = setup();
    repository.findById.mockResolvedValue(null);
    expect((await rejection(service.getDetail('x'))).status).toBe(404);
    expect((await rejection(service.getErrorsXlsx('x'))).status).toBe(404);
  });

  it('getErrorsXlsx arma la hoja y nombra el archivo con 8 caracteres del id', async () => {
    const { service, repository } = setup();
    repository.findById.mockResolvedValue(savedBatch('INVALID'));
    repository.findErrors.mockResolvedValue([
      { rowNumber: 2, column: 'grado', code: 'NOT_IN_CATALOG', message: '=cmd' },
    ]);
    const file = await service.getErrorsXlsx('11111111-aaaa-bbbb-cccc-222222222222');
    expect(file.fileName).toBe('errores-carga-11111111.xlsx');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file.content as unknown as ExcelJS.Buffer);
    const sheet = workbook.getWorksheet('Errores')!;
    expect(sheet.getRow(1).values).toEqual([undefined, 'fila', 'columna', 'codigo', 'mensaje']);
    expect(sheet.getRow(2).values).toEqual([undefined, 2, 'grado', 'NOT_IN_CATALOG', '=cmd']);
  });
});

describe('ImportsService.getTemplate', () => {
  it('entrega el xlsx con su nombre y tipo de contenido', async () => {
    const { service, catalogs } = setup();
    const file = await service.getTemplate('xlsx');
    expect(file.fileName).toBe('plantilla-estudiantes.xlsx');
    expect(file.contentType).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    // Un .xlsx es un zip: empieza por "PK".
    expect(file.buffer.subarray(0, 2).toString()).toBe('PK');
    expect(catalogs.getAll).toHaveBeenCalledOnce();
  });

  it('entrega el csv sin consultar los catálogos', async () => {
    const { service, catalogs } = setup();
    const file = await service.getTemplate('csv');
    expect(file.fileName).toBe('plantilla-estudiantes.csv');
    expect(file.contentType).toBe('text/csv; charset=utf-8');
    expect(file.buffer.toString('utf8')).toContain('tipo_documento,numero_documento');
    expect(catalogs.getAll).not.toHaveBeenCalled();
  });
});

const BATCH_ID = '11111111-aaaa-bbbb-cccc-222222222222';

/** Fila guardada de un lote, con los datos mínimos que usa la confirmación. */
function confirmRow(
  rowNumber: number,
  action: 'CREATE' | 'UPDATE',
  documentNumber: string,
  extra: Record<string, unknown> = {},
) {
  return {
    rowNumber,
    action,
    data: {
      documentTypeCode: 'TI',
      documentNumber,
      firstNames: 'Prueba',
      lastNames: 'Carga',
      birthDate: '2010-05-03',
      genderCode: 'F',
      email: `${documentNumber.toLowerCase()}@example.test`,
      phone: null,
      address: null,
      localityName: 'Norte',
      neighborhoodName: 'Abajo',
      localityId: 1,
      neighborhoodId: 2,
      gradeCode: '11',
      groupName: null,
      readyToGraduate: false,
      ...extra,
    },
  };
}

/** Estudiante guardado con los mismos datos que `confirmRow` (sin cambios). */
const storedStudent = (documentNumber: string, extra: Record<string, unknown> = {}) => ({
  id: `student-${documentNumber}`,
  documentNumber,
  firstNames: 'Prueba',
  lastNames: 'Carga',
  birthDate: new Date('2010-05-03'),
  genderCode: 'F',
  phone: null,
  address: null,
  localityId: 1,
  neighborhoodId: 2,
  gradeCode: '11',
  groupName: null,
  readyToGraduate: false,
  ...extra,
});

describe('ImportsService.confirm', () => {
  it('responde 404 si el lote no existe en el colegio', async () => {
    const { service, repository } = setup();
    repository.claimForConfirmation.mockResolvedValue(false);
    repository.findById.mockResolvedValue(null);
    const { status, body } = await rejection(inRequest(() => service.confirm(BATCH_ID)));
    expect(status).toBe(404);
    expect(body).toMatchObject({ code: ErrorCode.NOT_FOUND, message: 'No encontramos esa carga.' });
    expect(repository.transaction).not.toHaveBeenCalled();
  });

  it.each([
    ['IMPORTED', 'ya se importó'],
    ['INVALID', 'tiene errores'],
    ['IMPORTING', 'se está importando'],
    ['FAILED', 'falló'],
  ] as const)('responde 409 IMPORT_NOT_CONFIRMABLE si el lote está %s', async (state, text) => {
    const { service, repository } = setup();
    repository.claimForConfirmation.mockResolvedValue(false);
    repository.findById.mockResolvedValue(savedBatch('VALID', { status: state }));
    const { status, body } = await rejection(inRequest(() => service.confirm(BATCH_ID)));
    expect(status).toBe(409);
    expect(body?.code).toBe(ErrorCode.IMPORT_NOT_CONFIRMABLE);
    expect(body?.message).toContain(text);
    expect(repository.transaction).not.toHaveBeenCalled();
  });

  it('crea, actualiza, invita, avisa y audita; devuelve los conteos de invitaciones', async () => {
    const context = setup();
    const { service, repository, identityWriter, history, audit, identities } = context;
    const { invitations, invitationRows, notifications } = context;
    repository.findRows.mockResolvedValue([
      confirmRow(2, 'CREATE', 'A1'),
      confirmRow(3, 'CREATE', 'A2'),
      confirmRow(4, 'UPDATE', 'B1', { firstNames: 'Editado' }),
      confirmRow(5, 'UPDATE', 'B2'),
    ]);
    identities.findTakenDocuments.mockResolvedValue([
      { documentNumber: 'B1', tenantId: TENANT_ID, userId: 'u1' },
      { documentNumber: 'B2', tenantId: TENANT_ID, userId: 'u2' },
    ]);
    repository.findStudentsByDocuments.mockResolvedValue([
      storedStudent('B1'),
      storedStudent('B2'),
    ]);
    // Solo B1 tiene cambios reales.
    history.recordChanges.mockImplementation(async (_tx: unknown, input: { studentId: string }) =>
      input.studentId === 'student-B1'
        ? [{ field: 'firstNames', oldValue: 'Prueba', newValue: 'Editado' }]
        : [],
    );
    repository.findById.mockResolvedValue(
      savedBatch('VALID', { status: 'IMPORTED', unchangedCount: 1 }),
    );
    invitations.countByBatch.mockResolvedValue(
      new Map([[BATCH_ID, { invitationsPending: 2, invitationsTotal: 2 }]]),
    );

    const summary = await inRequest(() => service.confirm(BATCH_ID));

    expect(identityWriter.createManyStudentIdentities).toHaveBeenCalledTimes(1);
    expect(repository.createStudents).toHaveBeenCalledWith(
      TX,
      expect.arrayContaining([
        expect.objectContaining({ userId: 'account-1', documentNumber: 'A2' }),
      ]),
    );
    expect(repository.updateStudent).toHaveBeenCalledTimes(1);
    expect(repository.updateStudent).toHaveBeenCalledWith(
      TX,
      'student-B1',
      expect.objectContaining({ firstNames: 'Editado' }),
    );
    expect(history.recordChanges).toHaveBeenCalledWith(
      TX,
      expect.objectContaining({ source: 'IMPORT', changedByUserId: USER_ID }),
    );
    // 4 filas aplicadas, y de las 2 UPDATE una no cambió nada.
    expect(repository.completeBatch).toHaveBeenCalledWith(TX, BATCH_ID, 4, 1, expect.any(Date));
    expect(invitationRows.createPending).toHaveBeenCalledWith(TX, BATCH_ID, [
      'account-0',
      'account-1',
    ]);
    expect(invitations.send).toHaveBeenCalledWith(BATCH_ID, [
      expect.objectContaining({ userId: 'account-0', attempts: 1 }),
      expect.objectContaining({ userId: 'account-1', attempts: 1 }),
    ]);
    expect(notifications.notify).toHaveBeenCalledWith(USER_ID, {
      type: 'IMPORT_FINISHED',
      title: 'Terminó la carga «estudiantes.csv»',
      body: 'Estudiantes creados: 2. Actualizados: 1. Sin cambios: 1.',
      link: `/admin/imports/${BATCH_ID}`,
      tenantId: TENANT_ID,
    });
    expect(audit.log).toHaveBeenCalledWith({
      action: 'IMPORT_CONFIRMED',
      entityType: 'import_batch',
      entityId: BATCH_ID,
      metadata: { createdCount: 2, updatedCount: 1, unchangedCount: 1 },
    });
    expect(repository.markConflict).not.toHaveBeenCalled();
    expect(repository.markWorkerError).not.toHaveBeenCalled();
    expect(summary).toMatchObject({
      id: BATCH_ID,
      status: 'IMPORTED',
      unchangedCount: 1,
      invitationsPending: 2,
      invitationsTotal: 2,
    });
  });

  it('inserta las filas nuevas en bloques de 500', async () => {
    const { service, repository, identityWriter } = setup();
    repository.findRows.mockResolvedValue(
      Array.from({ length: 1001 }, (_, i) => confirmRow(i + 2, 'CREATE', `D${i}`)),
    );
    repository.findById.mockResolvedValue(savedBatch('VALID', { status: 'IMPORTED' }));
    await inRequest(() => service.confirm(BATCH_ID));
    expect(identityWriter.createManyStudentIdentities.mock.calls.map((c) => c[1].length)).toEqual([
      500, 500, 1,
    ]);
  });

  it('un fallo al avisar que terminó no rompe la confirmación', async () => {
    const { service, repository, notifications } = setup();
    repository.findRows.mockResolvedValue([confirmRow(2, 'CREATE', 'A1')]);
    repository.findById.mockResolvedValue(savedBatch('VALID', { status: 'IMPORTED' }));
    notifications.notify.mockRejectedValue(new Error('db caída'));

    const summary = await inRequest(() => service.confirm(BATCH_ID));

    expect(summary.status).toBe('IMPORTED');
  });

  it('un documento tomado desde la validación marca FAILED y responde 409 CONFLICT sin escribir', async () => {
    const { service, repository, identities, identityWriter, audit } = setup();
    repository.findRows.mockResolvedValue([confirmRow(2, 'CREATE', 'A1')]);
    identities.findTakenDocuments.mockResolvedValue([
      { documentNumber: 'A1', tenantId: 'otro', userId: 'u9' },
    ]);

    const { status, body } = await rejection(inRequest(() => service.confirm(BATCH_ID)));

    expect(status).toBe(409);
    expect(body?.code).toBe(ErrorCode.CONFLICT);
    expect(body?.message).not.toContain('A1');
    expect(repository.markConflict).toHaveBeenCalledWith(BATCH_ID, expect.any(Date));
    expect(repository.transaction).not.toHaveBeenCalled();
    expect(identityWriter.createManyStudentIdentities).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('una violación de unicidad dentro de la transacción también es 409 y deja FAILED', async () => {
    const { service, repository, identityWriter } = setup();
    repository.findRows.mockResolvedValue([confirmRow(2, 'CREATE', 'A1')]);
    identityWriter.createManyStudentIdentities.mockRejectedValue({ code: 'P2002' });

    const { status, body } = await rejection(inRequest(() => service.confirm(BATCH_ID)));

    expect(status).toBe(409);
    expect(body?.code).toBe(ErrorCode.CONFLICT);
    expect(repository.markConflict).toHaveBeenCalledTimes(1);
  });

  it('otro error deja FAILED con WORKER_ERROR y se relanza; si marcar FAILED falla, igual se relanza el original', async () => {
    const { service, repository, history, identities } = setup();
    repository.findRows.mockResolvedValue([confirmRow(2, 'UPDATE', 'B1')]);
    identities.findTakenDocuments.mockResolvedValue([
      { documentNumber: 'B1', tenantId: TENANT_ID, userId: 'u1' },
    ]);
    repository.findStudentsByDocuments.mockResolvedValue([storedStudent('B1')]);
    history.recordChanges.mockRejectedValue(new Error('falla inesperada'));
    repository.markWorkerError.mockRejectedValue(new Error('tampoco se pudo'));

    await expect(inRequest(() => service.confirm(BATCH_ID))).rejects.toThrow('falla inesperada');
    expect(repository.markWorkerError).toHaveBeenCalledTimes(1);
    expect(repository.markConflict).not.toHaveBeenCalled();
  });
});

describe('ImportsService.retryInvitations', () => {
  it('responde 404 si el lote no existe en el colegio', async () => {
    const { service, repository, invitations } = setup();
    repository.findById.mockResolvedValue(null);
    const { status } = await rejection(inRequest(() => service.retryInvitations(BATCH_ID)));
    expect(status).toBe(404);
    expect(invitations.retry).not.toHaveBeenCalled();
  });

  it('responde 409 IMPORT_NOT_RETRYABLE si el lote no está IMPORTED', async () => {
    const { service, repository, invitations } = setup();
    repository.findById.mockResolvedValue(savedBatch('VALID'));
    const { status, body } = await rejection(inRequest(() => service.retryInvitations(BATCH_ID)));
    expect(status).toBe(409);
    expect(body?.code).toBe(ErrorCode.IMPORT_NOT_RETRYABLE);
    expect(invitations.retry).not.toHaveBeenCalled();
  });

  it('devuelve cuántas se volvieron a encolar', async () => {
    const { service, repository } = setup();
    repository.findById.mockResolvedValue(savedBatch('VALID', { status: 'IMPORTED' }));
    await expect(inRequest(() => service.retryInvitations(BATCH_ID))).resolves.toEqual({
      requeued: 2,
    });
  });
});

describe('ImportsService con la cola (HU-39)', () => {
  /** Mismo montaje, pero con Redis disponible. */
  function queued() {
    const context = setup();
    context.jobs.isEnabled.mockReturnValue(true);
    return context;
  }

  const jobData = { tenantId: TENANT_ID, userId: USER_ID, batchId: BATCH_ID };

  it('al subir guarda el lote VALIDATING con el archivo y encola la validación', async () => {
    const { service, repository, jobs, identities } = queued();
    const file = csvFile([validValues(1)]);

    const detail = await inRequest(() => service.validateUpload(file));

    expect(detail.status).toBe('VALIDATING');
    expect(repository.createValidatingBatch).toHaveBeenCalledWith(
      expect.objectContaining({ totalRows: 1, fileData: file.buffer, uploadedByUserId: USER_ID }),
    );
    expect(jobs.enqueue).toHaveBeenCalledWith('imports:validate', {
      ...jobData,
      batchId: detail.id,
    });
    expect(identities.findTakenDocuments).not.toHaveBeenCalled();
    expect(repository.createValidBatch).not.toHaveBeenCalled();
  });

  it('con la plantilla mala responde 400 sin crear ni encolar nada', async () => {
    const { service, repository, jobs } = queued();
    const buffer = Buffer.from('nombre\nAna\n');
    const file = { originalname: 'otro.csv', buffer, size: buffer.length };

    const { status } = await rejection(inRequest(() => service.validateUpload(file)));

    expect(status).toBe(400);
    expect(repository.createValidatingBatch).not.toHaveBeenCalled();
    expect(jobs.enqueue).not.toHaveBeenCalled();
  });

  it('el worker valida por bloques de 500, mueve el avance y guarda el resultado', async () => {
    const { service, repository } = setup();
    repository.findById.mockResolvedValue(savedBatch('VALID', { status: 'VALIDATING' }));
    const rows = Array.from({ length: 501 }, (_, i) =>
      validValues(1, { documentNumber: `DOC${i}`, email: `d${i}@example.test` }),
    );
    repository.findFile.mockResolvedValue({
      fileName: 'estudiantes.csv',
      buffer: csvFile(rows).buffer,
    });

    await inRequest(() => service.runValidation(BATCH_ID));

    expect(repository.saveProgress.mock.calls.map((call) => call[2])).toEqual([79, 80, 90]);
    expect(repository.finishValidation).toHaveBeenCalledWith(
      BATCH_ID,
      expect.objectContaining({ status: 'VALID', newCount: 501, updateCount: 0 }),
    );
  });

  it('el worker ignora un trabajo cuyo lote ya cambió de estado', async () => {
    const { service, repository } = setup();
    repository.findById.mockResolvedValue(savedBatch('VALID'));

    await inRequest(() => service.runValidation(BATCH_ID));
    await inRequest(() => service.runConfirmation(BATCH_ID));

    expect(repository.findFile).not.toHaveBeenCalled();
    expect(repository.findRows).not.toHaveBeenCalled();
  });

  it('confirmar solo reclama el lote, encola y devuelve IMPORTING', async () => {
    const { service, repository, jobs } = queued();
    repository.findById.mockResolvedValue(savedBatch('VALID', { status: 'IMPORTING' }));

    const summary = await inRequest(() => service.confirm(BATCH_ID));

    expect(summary.status).toBe('IMPORTING');
    expect(jobs.enqueue).toHaveBeenCalledWith('imports:confirm', jobData);
    expect(repository.findRows).not.toHaveBeenCalled();
  });

  it('si otro trabajo ya terminó el lote, la transacción se revierte sin avisar ni invitar', async () => {
    const { service, repository, invitations, notifications } = setup();
    repository.findById.mockResolvedValue(savedBatch('VALID', { status: 'IMPORTING' }));
    repository.findRows.mockResolvedValue([confirmRow(2, 'CREATE', 'A1')]);
    repository.completeBatch.mockResolvedValue(false);

    await expect(inRequest(() => service.runConfirmation(BATCH_ID))).rejects.toThrow();

    expect(invitations.send).not.toHaveBeenCalled();
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('reintentar un lote que falló validando lo reclama, encola y audita', async () => {
    const { service, repository, jobs, audit } = queued();
    repository.findById
      .mockResolvedValueOnce(
        savedBatch('VALID', { status: 'FAILED', failureReason: 'WORKER_ERROR' }),
      )
      .mockResolvedValue(savedBatch('VALID', { status: 'VALIDATING' }));
    repository.claimForRetry.mockResolvedValue('VALIDATING');

    const summary = await inRequest(() => service.retry(BATCH_ID));

    expect(summary.status).toBe('VALIDATING');
    expect(jobs.enqueue).toHaveBeenCalledWith('imports:validate', jobData);
    expect(audit.log).toHaveBeenCalledWith({
      action: 'IMPORT_RETRIED',
      entityType: 'import_batch',
      entityId: BATCH_ID,
    });
  });

  it.each([
    ['VALIDATING', 'imports:validate'],
    ['IMPORTING', 'imports:confirm'],
  ] as const)('reencola un lote %s que perdió su trabajo', async (status, job) => {
    const { service, repository, jobs } = queued();
    repository.findById.mockResolvedValue(savedBatch('VALID', { status }));

    await inRequest(() => service.retry(BATCH_ID));

    expect(jobs.hasLiveJob).toHaveBeenCalledWith(job, BATCH_ID);
    expect(jobs.enqueue).toHaveBeenCalledWith(job, jobData);
    expect(repository.claimForRetry).not.toHaveBeenCalled();
  });

  it('no toca un lote cuyo trabajo sigue vivo', async () => {
    const { service, repository, jobs } = queued();
    repository.findById.mockResolvedValue(savedBatch('VALID', { status: 'IMPORTING' }));
    jobs.hasLiveJob.mockResolvedValue(true);

    const { status, body } = await rejection(inRequest(() => service.retry(BATCH_ID)));

    expect(status).toBe(409);
    expect(body?.code).toBe(ErrorCode.IMPORT_NOT_RETRYABLE);
    expect(jobs.enqueue).not.toHaveBeenCalled();
  });

  it('un choque de datos tiene su propio mensaje 409', async () => {
    const { service, repository } = queued();
    repository.findById.mockResolvedValue(
      savedBatch('VALID', { status: 'FAILED', failureReason: 'CONFLICT' }),
    );

    const { status, body } = await rejection(inRequest(() => service.retry(BATCH_ID)));

    expect(status).toBe(409);
    expect(body).toMatchObject({
      code: ErrorCode.IMPORT_NOT_RETRYABLE,
      message:
        'Esta carga no se puede reintentar porque algunos documentos o correos se registraron después de validarla. Vuelve a subir el archivo.',
    });
    expect(repository.claimForRetry).not.toHaveBeenCalled();
  });

  it.each(['VALID', 'INVALID', 'IMPORTED', 'FAILED', 'IMPORTING'] as const)(
    'sin Redis o terminado (%s) no hay nada que reintentar',
    async (status) => {
      const { service, repository, audit } = setup();
      repository.findById.mockResolvedValue(savedBatch('VALID', { status }));

      const { status: code, body } = await rejection(inRequest(() => service.retry(BATCH_ID)));

      expect(code).toBe(409);
      expect(body?.message).toBe(
        'Esta carga no tiene nada que reintentar: todavía se está procesando o ya terminó.',
      );
      expect(audit.log).not.toHaveBeenCalled();
    },
  );

  it('retry responde 404 si el lote no existe en el colegio', async () => {
    const { service, repository } = queued();
    repository.findById.mockResolvedValue(null);
    expect((await rejection(inRequest(() => service.retry(BATCH_ID)))).status).toBe(404);
  });

  it.each([
    ['sin trabajo', false, true],
    ['con trabajo vivo', true, false],
  ])('el detalle de un lote en proceso %s dice stalled=%s', async (_, alive, stalled) => {
    const { service, repository, jobs } = queued();
    repository.findById.mockResolvedValue(savedBatch('VALID', { status: 'VALIDATING' }));
    jobs.hasLiveJob.mockResolvedValue(alive);

    expect((await service.getDetail(BATCH_ID)).stalled).toBe(stalled);
    expect(jobs.hasLiveJob).toHaveBeenCalledWith('imports:validate', BATCH_ID);
  });

  it('sin Redis o si la cola no responde, stalled es false', async () => {
    const { service, repository, jobs } = setup();
    repository.findById.mockResolvedValue(savedBatch('VALID', { status: 'IMPORTING' }));
    expect((await service.getDetail(BATCH_ID)).stalled).toBe(false);

    jobs.isEnabled.mockReturnValue(true);
    jobs.hasLiveJob.mockRejectedValue(new Error('redis caído'));
    expect((await service.getDetail(BATCH_ID)).stalled).toBe(false);
  });
});
