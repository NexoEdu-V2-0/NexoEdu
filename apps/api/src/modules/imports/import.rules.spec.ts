import {
  IMPORT_COLUMNS,
  ImportRowAction,
  ImportRowErrorCode,
  type CatalogsResponse,
} from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import {
  assertTemplateHeaders,
  buildErrorsRows,
  classifyRowsAgainstDatabase,
  findDuplicatesInFile,
  normalizeRow,
  resolveCatalogIds,
  validateRow,
} from './import.rules';

const catalogs: CatalogsResponse = {
  documentTypes: [
    { code: 'TI', name: 'Tarjeta de identidad' },
    { code: 'CC', name: 'Cédula' },
  ],
  genders: [
    { code: 'F', name: 'Femenino' },
    { code: 'M', name: 'Masculino' },
  ],
  grades: [
    { code: '10', name: 'Décimo' },
    { code: '11', name: 'Once' },
  ],
  localities: [
    { id: 1, code: 'SUR', name: 'Suroccidente' },
    { id: 2, code: 'RIO', name: 'Riomar' },
  ],
  neighborhoods: [
    { id: 10, localityId: 1, name: 'Alfonso López', code: 'AL' },
    { id: 20, localityId: 2, name: 'El Poblado', code: 'EP' },
  ],
};

// 15 de diciembre de 2026, mediodía en Bogotá.
const today = new Date('2026-12-15T17:00:00Z');

/** Celdas de una fila válida, por encabezado de la plantilla. */
function validValues(): Record<string, string> {
  return {
    tipo_documento: 'TI',
    numero_documento: '1043123456',
    nombres: 'Ana María',
    apellidos: 'Pérez Gómez',
    fecha_nacimiento: '2010-05-03',
    genero: 'F',
    correo: 'ana.perez@example.com',
    telefono: '3001234567',
    direccion: 'Calle 45 # 12-34',
    localidad: 'Suroccidente',
    barrio: 'Alfonso López',
    grado: '10',
    grupo: '10A',
    por_graduarse: 'NO',
  };
}

/** Normaliza una fila válida cambiando solo algunas celdas. */
function rowWith(changes: Record<string, string>) {
  return normalizeRow({ ...validValues(), ...changes });
}

/** Códigos de error que produce una fila con esos cambios. */
function codesFor(changes: Record<string, string>): string[] {
  return validateRow(rowWith(changes), 2, catalogs, today).map((error) => error.code);
}

describe('assertTemplateHeaders', () => {
  const expected = IMPORT_COLUMNS.map((column) => column.header);

  it('acepta los encabezados de la plantilla', () => {
    expect(assertTemplateHeaders(expected)).toEqual([]);
  });

  it('ignora mayúsculas y espacios', () => {
    const messy = expected.map((header) => `  ${header.toUpperCase()} `);
    expect(assertTemplateHeaders(messy)).toEqual([]);
  });

  it('avisa de columnas faltantes', () => {
    const problems = assertTemplateHeaders(expected.slice(1));
    expect(problems.join(' ')).toContain('tipo_documento');
  });

  it('avisa de columnas que no son de la plantilla', () => {
    const problems = assertTemplateHeaders([...expected, 'extra']);
    expect(problems.join(' ')).toContain('extra');
  });

  it('avisa cuando el orden es distinto', () => {
    const swapped = [expected[1], expected[0], ...expected.slice(2)];
    expect(assertTemplateHeaders(swapped)).toEqual([
      'Las columnas no están en el orden de la plantilla.',
    ]);
  });
});

describe('normalizeRow', () => {
  it('limpia documento, correo y códigos', () => {
    const row = rowWith({
      tipo_documento: ' ti ',
      numero_documento: ' 1.043 123-456a ',
      correo: '  Ana.Perez@Example.COM ',
      genero: 'f',
    });
    expect(row.documentTypeCode).toBe('TI');
    expect(row.documentNumber).toBe('1043123456A');
    expect(row.email).toBe('ana.perez@example.com');
    expect(row.genderCode).toBe('F');
  });

  it('convierte los opcionales vacíos en null', () => {
    const row = rowWith({ telefono: '  ', direccion: '', grupo: '' });
    expect(row.phone).toBeNull();
    expect(row.address).toBeNull();
    expect(row.groupName).toBeNull();
  });

  it.each([
    ['SI', true],
    ['si', true],
    ['SÍ', true],
    ['NO', false],
    ['', false],
  ])('por_graduarse "%s" es %s', (text, expected) => {
    const row = rowWith({ por_graduarse: text });
    expect(row.readyToGraduate).toBe(expected);
    expect(row.invalidReadyToGraduate).toBeNull();
  });

  it('marca como inválido un por_graduarse que no es SI ni NO', () => {
    expect(rowWith({ por_graduarse: 'tal vez' }).invalidReadyToGraduate).toBe('tal vez');
  });

  it('arregla las mayúsculas de nombres y apellidos', () => {
    const row = rowWith({ nombres: 'ANA  MARÍA', apellidos: 'de la cruz' });
    expect(row.firstNames).toBe('Ana María');
    expect(row.lastNames).toBe('De la Cruz');
  });

  it('rechaza nombres con números o símbolos', () => {
    expect(codesFor({ nombres: 'Ana2' })).toEqual(['INVALID_FORMAT']);
    expect(codesFor({ apellidos: 'Pérez @' })).toEqual(['INVALID_FORMAT']);
  });

  it('tolera que falte una columna', () => {
    expect(normalizeRow({}).documentNumber).toBe('');
  });
});

describe('resolveCatalogIds', () => {
  it('completa los ids ignorando tildes y mayúsculas', () => {
    const row = resolveCatalogIds(
      rowWith({ localidad: 'SUROCCIDENTE', barrio: 'alfonso lopez' }),
      catalogs,
    );
    expect(row.localityId).toBe(1);
    expect(row.neighborhoodId).toBe(10);
  });

  it('deja null lo que no existe', () => {
    const row = resolveCatalogIds(rowWith({ localidad: 'Marte' }), catalogs);
    expect(row.localityId).toBeNull();
  });
});

describe('validateRow', () => {
  it('no devuelve errores para una fila válida', () => {
    expect(validateRow(rowWith({}), 2, catalogs, today)).toEqual([]);
  });

  it('acepta la fila con solo los obligatorios', () => {
    expect(codesFor({ telefono: '', direccion: '', grupo: '', por_graduarse: '' })).toEqual([]);
  });

  it('reporta cada obligatorio vacío con su columna', () => {
    const errors = validateRow(normalizeRow({}), 7, catalogs, today);
    const required = errors.filter((error) => error.code === ImportRowErrorCode.REQUIRED);
    expect(required).toHaveLength(10);
    expect(required[0]).toMatchObject({ rowNumber: 7, column: 'tipo_documento' });
    expect(required[0].message).toContain('tipo_documento');
  });

  it('no suma errores de formato ni de catálogo a un campo vacío', () => {
    const codes = validateRow(normalizeRow({}), 2, catalogs, today).map((error) => error.code);
    expect(new Set(codes)).toEqual(new Set([ImportRowErrorCode.REQUIRED]));
  });

  it.each([
    ['numero_documento', 'AB'],
    ['numero_documento', 'A'.repeat(21)],
    ['numero_documento', 'ABC_123'],
    ['correo', 'sin-arroba'],
    ['correo', 'a@b'],
    ['fecha_nacimiento', '03/05/2010'],
    ['fecha_nacimiento', '2010-02-31'],
    ['telefono', '123456'],
    ['telefono', '1234567890123456'],
    ['telefono', '300-123-4567'],
    ['por_graduarse', 'QUIZAS'],
  ])('%s = "%s" es INVALID_FORMAT', (column, value) => {
    expect(codesFor({ [column]: value })).toContain(ImportRowErrorCode.INVALID_FORMAT);
  });

  it('acepta documentos de 3 y 20 caracteres', () => {
    expect(codesFor({ numero_documento: 'A1B' })).toEqual([]);
    expect(codesFor({ numero_documento: 'A'.repeat(20) })).toEqual([]);
  });

  it.each([
    ['tipo_documento', 'XX'],
    ['genero', 'Z'],
    ['grado', '99'],
    ['localidad', 'Marte'],
    ['barrio', 'Inventado'],
  ])('%s = "%s" es NOT_IN_CATALOG', (column, value) => {
    expect(codesFor({ [column]: value })).toContain(ImportRowErrorCode.NOT_IN_CATALOG);
  });

  it('compara localidad y barrio sin tildes ni mayúsculas', () => {
    expect(codesFor({ localidad: 'suroccidente', barrio: 'ALFONSO LOPEZ' })).toEqual([]);
  });

  it('reporta el barrio que no es de la localidad', () => {
    const errors = validateRow(rowWith({ barrio: 'El Poblado' }), 2, catalogs, today);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({
      code: ImportRowErrorCode.NEIGHBORHOOD_NOT_IN_LOCALITY,
      column: 'barrio',
    });
  });

  it.each([
    ['2022-12-15', true],
    ['2022-12-16', false],
    ['2000-12-16', true],
    ['2000-12-15', false],
  ])('fecha de nacimiento %s con edad válida: %s', (birthDate, valid) => {
    const codes = codesFor({ fecha_nacimiento: birthDate });
    expect(codes.includes(ImportRowErrorCode.INVALID_AGE)).toBe(!valid);
  });

  it('usa la fecha de Bogotá para la edad', () => {
    // 16 dic 02:00 UTC todavía es 15 dic en Bogotá: quien nació el 2022-12-16 aún no cumple 4.
    const late = new Date('2026-12-16T02:00:00Z');
    const errors = validateRow(rowWith({ fecha_nacimiento: '2022-12-16' }), 2, catalogs, late);
    expect(errors.map((error) => error.code)).toEqual([ImportRowErrorCode.INVALID_AGE]);
  });

  it('por_graduarse SI solo vale en grado 11', () => {
    expect(codesFor({ por_graduarse: 'SI', grado: '11' })).toEqual([]);
    expect(codesFor({ por_graduarse: 'SI', grado: '10' })).toEqual([
      ImportRowErrorCode.GRADUATION_ONLY_GRADE_11,
    ]);
  });

  it('no inventa un error de edad si la fecha ya falló por formato', () => {
    expect(codesFor({ fecha_nacimiento: 'ayer' })).toEqual([ImportRowErrorCode.INVALID_FORMAT]);
  });

  it('reporta varios errores de una misma fila', () => {
    const codes = codesFor({ correo: 'mal', grado: '99', fecha_nacimiento: '1990-01-01' });
    expect(codes).toEqual(
      expect.arrayContaining([
        ImportRowErrorCode.INVALID_FORMAT,
        ImportRowErrorCode.NOT_IN_CATALOG,
        ImportRowErrorCode.INVALID_AGE,
      ]),
    );
  });
});

/** Datos que solo importan cuando el documento es de un retirado. */
const IDENTITY = { documentTypeCode: 'TI', birthDate: '2012-05-10' };

describe('findDuplicatesInFile', () => {
  it('no reporta nada si no hay repetidos', () => {
    const rows = [
      { rowNumber: 2, documentNumber: 'A1', ...IDENTITY, email: 'a@x.co' },
      { rowNumber: 3, documentNumber: 'B2', ...IDENTITY, email: 'b@x.co' },
    ];
    expect(findDuplicatesInFile(rows)).toEqual([]);
  });

  it('reporta cada aparición después de la primera y menciona la primera fila', () => {
    const rows = [
      { rowNumber: 2, documentNumber: 'A1', ...IDENTITY, email: 'a@x.co' },
      { rowNumber: 3, documentNumber: 'A1', ...IDENTITY, email: 'b@x.co' },
      { rowNumber: 4, documentNumber: 'A1', ...IDENTITY, email: 'c@x.co' },
    ];
    const errors = findDuplicatesInFile(rows);
    expect(errors.map((error) => error.rowNumber)).toEqual([3, 4]);
    expect(errors[0]).toMatchObject({
      code: ImportRowErrorCode.DUPLICATE_IN_FILE,
      column: 'numero_documento',
    });
    expect(errors[0].message).toContain('fila 2');
    // El mensaje se guarda para siempre en import_errors: no lleva el documento.
    expect(errors[0].message).not.toContain('A1');
  });

  it('reporta correos repetidos en la columna correo', () => {
    const rows = [
      { rowNumber: 2, documentNumber: 'A1', ...IDENTITY, email: 'a@x.co' },
      { rowNumber: 3, documentNumber: 'B2', ...IDENTITY, email: 'a@x.co' },
    ];
    const errors = findDuplicatesInFile(rows);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ rowNumber: 3, column: 'correo' });
  });

  it('ignora los valores vacíos', () => {
    const rows = [
      { rowNumber: 2, documentNumber: '', ...IDENTITY, email: '' },
      { rowNumber: 3, documentNumber: '', ...IDENTITY, email: '' },
    ];
    expect(findDuplicatesInFile(rows)).toEqual([]);
  });
});

describe('classifyRowsAgainstDatabase', () => {
  const rows = [
    { rowNumber: 2, documentNumber: 'NEW1', ...IDENTITY, email: 'nuevo@x.co' },
    { rowNumber: 3, documentNumber: 'MINE', ...IDENTITY, email: 'mio@x.co' },
    { rowNumber: 4, documentNumber: 'OTHER', ...IDENTITY, email: 'otro@x.co' },
  ];
  const taken = [
    { documentNumber: 'MINE', tenantId: 't1', userId: 'u-mine' },
    { documentNumber: 'OTHER', tenantId: 't2', userId: 'u-other' },
  ];

  it('marca CREATE, UPDATE y el error del otro colegio', () => {
    const result = classifyRowsAgainstDatabase(rows, taken, [], 't1');
    expect(result.actions.get(2)).toBe(ImportRowAction.CREATE);
    expect(result.actions.get(3)).toBe(ImportRowAction.UPDATE);
    expect(result.actions.has(4)).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({
      rowNumber: 4,
      column: 'numero_documento',
      code: ImportRowErrorCode.DOCUMENT_IN_OTHER_SCHOOL,
    });
  });

  it('reporta el correo usado solo en filas CREATE', () => {
    const result = classifyRowsAgainstDatabase(
      rows,
      taken,
      [{ email: 'NUEVO@x.co', userId: 'u-x' }],
      't1',
    );
    expect(result.errors).toHaveLength(2);
    expect(
      result.errors.find((error) => error.code === ImportRowErrorCode.EMAIL_TAKEN),
    ).toMatchObject({
      rowNumber: 2,
      column: 'correo',
    });
  });

  it('reporta el correo tomado en una fila CREATE', () => {
    const result = classifyRowsAgainstDatabase(
      rows,
      taken,
      [{ email: 'nuevo@x.co', userId: 'u-x' }],
      't1',
    );
    expect(result.errors.filter((e) => e.code === ImportRowErrorCode.EMAIL_TAKEN)).toEqual([
      expect.objectContaining({ rowNumber: 2, column: 'correo' }),
    ]);
  });

  it('en una fila UPDATE acepta el correo del propio estudiante', () => {
    const result = classifyRowsAgainstDatabase(
      rows,
      taken,
      [{ email: 'mio@x.co', userId: 'u-mine' }],
      't1',
    );
    expect(result.errors.map((error) => error.rowNumber)).toEqual([4]);
    expect(result.actions.get(3)).toBe(ImportRowAction.UPDATE);
  });

  it('en una fila UPDATE rechaza el correo de otra cuenta', () => {
    const result = classifyRowsAgainstDatabase(
      rows,
      taken,
      [{ email: 'mio@x.co', userId: 'u-someone-else' }],
      't1',
    );
    expect(result.errors).toContainEqual(
      expect.objectContaining({
        rowNumber: 3,
        column: 'correo',
        code: ImportRowErrorCode.EMAIL_TAKEN,
      }),
    );
    expect(result.actions.get(3)).toBe(ImportRowAction.UPDATE);
  });

  describe('con el documento de un retirado', () => {
    const released = (birthDate: string, tenantId = 't2') => ({
      documentNumber: 'OTHER',
      tenantId,
      userId: 'u-other',
      released: {
        documentTypeCode: 'TI',
        birthDate,
        accountEmail: 'otro@x.co',
        pendingActivation: false,
      },
    });
    const row = [rows[2]];

    it.each(['t2', 't1'])('lo matricula (CREATE) aunque sea de %s', (tenantId) => {
      const result = classifyRowsAgainstDatabase(
        row,
        [released('2012-05-10', tenantId)],
        [{ email: 'otro@x.co', userId: 'u-other' }],
        't1',
      );
      expect(result.errors).toEqual([]);
      expect(result.actions.get(4)).toBe(ImportRowAction.CREATE);
    });

    it('es error si la fecha de nacimiento no coincide', () => {
      const result = classifyRowsAgainstDatabase(row, [released('2011-01-01')], [], 't1');
      expect(result.errors).toMatchObject([{ code: ImportRowErrorCode.STUDENT_DATA_MISMATCH }]);
      expect(result.actions.size).toBe(0);
    });

    it('es error si el correo es de otra cuenta', () => {
      const result = classifyRowsAgainstDatabase(
        row,
        [released('2012-05-10')],
        [{ email: 'otro@x.co', userId: 'u-x' }],
        't1',
      );
      expect(result.errors).toMatchObject([{ code: ImportRowErrorCode.EMAIL_TAKEN }]);
    });
  });

  it('los mensajes no repiten el documento ni el correo (Ley 1581)', () => {
    const result = classifyRowsAgainstDatabase(
      rows,
      taken,
      [{ email: 'nuevo@x.co', userId: 'u-x' }],
      't1',
    );
    for (const error of result.errors) {
      expect(error.message).not.toMatch(/OTHER|nuevo@x\.co/);
    }
  });

  it('con la base vacía todo es CREATE', () => {
    const result = classifyRowsAgainstDatabase(rows, [], [], 't1');
    expect(result.errors).toEqual([]);
    expect([...result.actions.values()]).toEqual(['CREATE', 'CREATE', 'CREATE']);
  });
});

describe('buildErrorsRows', () => {
  it('sin errores no deja filas', () => {
    expect(buildErrorsRows([])).toEqual([]);
  });

  it('arma una fila por error, con el número de fila como número', () => {
    const rows = buildErrorsRows([
      { rowNumber: 3, column: 'correo', code: 'INVALID_FORMAT', message: 'Mal, muy mal' },
      { rowNumber: 4, column: null, code: 'REQUIRED', message: '=cmd()' },
    ]);
    expect(rows).toEqual([
      [3, 'correo', 'INVALID_FORMAT', 'Mal, muy mal'],
      [4, '', 'REQUIRED', '=cmd()'],
    ]);
  });
});
