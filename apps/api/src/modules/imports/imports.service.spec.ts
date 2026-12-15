import { ErrorCode, IMPORT_COLUMNS } from '@nexoedu/shared';
import { describe, expect, it, vi } from 'vitest';
import { runWithRequestContext } from '../../common/context/request-context';
import type { CatalogService } from '../../core/catalogs/catalog.service';
import type { StudentIdentityService } from '../students/student-identity.service';
import { ImportsService } from './imports.service';
import type { ImportBatchRow } from './imports.mapper';
import type { ImportsRepository } from './imports.repository';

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
    uploadedByUserId: USER_ID,
    createdAt: new Date('2026-12-15T10:00:00Z'),
    finishedAt: new Date('2026-12-15T10:00:01Z'),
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
  };
  const repository = {
    createInvalidBatch: vi.fn().mockImplementation(async () => savedBatch('INVALID')),
    createValidBatch: vi.fn().mockImplementation(async () => savedBatch('VALID')),
    findPage: vi.fn(),
    findById: vi.fn(),
    findErrors: vi.fn().mockResolvedValue([]),
  };
  const service = new ImportsService(
    catalogs as unknown as CatalogService,
    identities as unknown as StudentIdentityService,
    repository as unknown as ImportsRepository,
  );
  return { service, catalogs, identities, repository };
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
  it('lista con total y devuelve fechas ISO', async () => {
    const { service, repository } = setup();
    repository.findPage.mockResolvedValue({ items: [savedBatch('VALID')], total: 7 });
    const page = await service.list({ page: 2, pageSize: 1 });
    expect(repository.findPage).toHaveBeenCalledWith(2, 1);
    expect(page).toMatchObject({ total: 7, page: 2, pageSize: 1 });
    expect(page.items[0]).toMatchObject({
      createdAt: '2026-12-15T10:00:00.000Z',
      invitationsPending: null,
    });
  });

  it('getDetail y getErrorsCsv responden 404 si el lote no existe', async () => {
    const { service, repository } = setup();
    repository.findById.mockResolvedValue(null);
    expect((await rejection(service.getDetail('x'))).status).toBe(404);
    expect((await rejection(service.getErrorsCsv('x'))).status).toBe(404);
  });

  it('getErrorsCsv antepone el BOM y nombra el archivo con 8 caracteres del id', async () => {
    const { service, repository } = setup();
    repository.findById.mockResolvedValue(savedBatch('INVALID'));
    repository.findErrors.mockResolvedValue([
      { rowNumber: 2, column: 'grado', code: 'NOT_IN_CATALOG', message: '=cmd' },
    ]);
    const file = await service.getErrorsCsv('11111111-aaaa-bbbb-cccc-222222222222');
    expect(file.fileName).toBe('errores-carga-11111111.csv');
    expect(file.content.startsWith('\uFEFFfila,columna,codigo,mensaje')).toBe(true);
    expect(file.content).toContain("'=cmd");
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
