import { describe, expect, it } from 'vitest';
import {
  assertTenantSchemaName,
  checkTenantMigrationSql,
  findInvalidMigrations,
  formatMigrationReport,
  hasFailures,
  parseAppliedMigrations,
  summarizeMigrationError,
  withSchema,
  wrapInDoBlock,
  type MigrationReport,
} from './tenant-migration.rules';

describe('assertTenantSchemaName', () => {
  it('acepta tenant_ con 12 hexadecimales', () => {
    expect(() => assertTenantSchemaName('tenant_0123456789ab')).not.toThrow();
  });

  it.each(['public', 'tenant_ABCDEF012345', 'tenant_123', 'tenant_0123456789ab; DROP', ''])(
    'rechaza "%s"',
    (name) => {
      expect(() => assertTenantSchemaName(name)).toThrow();
    },
  );
});

describe('withSchema', () => {
  it('agrega el schema y conserva los parámetros que ya traía', () => {
    const url = withSchema('postgresql://u:p@host:5432/db?sslmode=require', 'tenant_0123456789ab');
    const parsed = new URL(url);
    expect(parsed.searchParams.get('schema')).toBe('tenant_0123456789ab');
    expect(parsed.searchParams.get('sslmode')).toBe('require');
  });

  it('reemplaza un schema que ya viniera en la URL', () => {
    const url = withSchema('postgresql://u:p@host/db?schema=public', 'tenant_0123456789ab');
    expect(new URL(url).searchParams.getAll('schema')).toEqual(['tenant_0123456789ab']);
  });
});

describe('parseAppliedMigrations', () => {
  it('lee las migraciones del árbol que imprime Prisma', () => {
    const output = [
      'The following migration(s) have been applied:',
      '',
      'migrations/',
      '  └─ 20261211220754_tenant_init/',
      '    └─ migration.sql',
      '  └─ 20261220000000_add_contacts/',
      '    └─ migration.sql',
    ].join('\n');
    expect(parseAppliedMigrations(output)).toEqual([
      '20261211220754_tenant_init',
      '20261220000000_add_contacts',
    ]);
  });

  it('devuelve vacío si no había pendientes', () => {
    expect(parseAppliedMigrations('No pending migrations to apply.')).toEqual([]);
  });
});

describe('summarizeMigrationError', () => {
  it('oculta las URLs de conexión (traen la contraseña)', () => {
    const message = summarizeMigrationError(
      new Error('Error: no conecta a postgresql://user:secreto@host:5432/db?schema=x'),
    );
    expect(message).not.toContain('secreto');
    expect(message).toContain('<url oculta>');
  });

  it('usa la salida del CLI y se salta las líneas de contexto', () => {
    const failure = Object.assign(new Error('Command failed'), {
      stdout: 'Loaded Prisma config from prisma.tenant.config.ts.\n',
      stderr: 'Error: P3005 The database schema is not empty.',
    });
    expect(summarizeMigrationError(failure)).toBe('Error: P3005 The database schema is not empty.');
  });

  it('recorta mensajes largos', () => {
    expect(summarizeMigrationError(new Error('x'.repeat(1000)), 50)).toHaveLength(50);
  });
});

describe('formatMigrationReport y hasFailures', () => {
  const reports: MigrationReport[] = [
    {
      schemaName: 'tenant_aaaaaaaaaaaa',
      result: 'APPLIED',
      appliedMigrations: ['m1'],
      error: null,
    },
    { schemaName: 'tenant_bbbbbbbbbbbb', result: 'FAILED', appliedMigrations: [], error: 'falló' },
  ];

  it('imprime una fila por colegio con sus columnas', () => {
    const lines = formatMigrationReport(reports);
    expect(lines[0]).toMatch(/^schema\s+\| resultado \| aplicadas \| error$/);
    expect(lines).toHaveLength(4);
    expect(lines[2]).toContain('tenant_aaaaaaaaaaaa | APPLIED');
    expect(lines[3]).toContain('FAILED    | 0         | falló');
  });

  it('marca la ejecución como fallida si un colegio falló', () => {
    expect(hasFailures(reports)).toBe(true);
    expect(hasFailures([reports[0]])).toBe(false);
  });
});

describe('checkTenantMigrationSql', () => {
  it('reconoce el bloque DO, con comentarios y espacios antes', () => {
    const sql =
      '\n-- CreateTable\n  DO $migration$ BEGIN\n  CREATE TABLE a (id int);\nEND $migration$;\n';
    expect(checkTenantMigrationSql(sql)).toBe('DO_BLOCK');
  });

  it('reconoce la marca no-transaction con motivo', () => {
    const sql =
      '-- no-transaction: CREATE INDEX CONCURRENTLY\nCREATE INDEX CONCURRENTLY i ON a (id);';
    expect(checkTenantMigrationSql(sql)).toBe('NO_TRANSACTION');
  });

  it.each([
    ['SQL suelto', 'CREATE TABLE a (id int);'],
    ['vacío', ''],
    ['marca sin motivo', '-- no-transaction:\nCREATE INDEX CONCURRENTLY i ON a (id);'],
    ['DO sin cerrar', 'DO $migration$ BEGIN\n  CREATE TABLE a (id int);\n'],
    ['DO con otra etiqueta', 'DO $$ BEGIN\n  SELECT 1;\nEND $$;'],
    ['SQL después del DO', 'DO $migration$ BEGIN\nEND $migration$;\nCREATE TABLE a (id int);'],
  ])('marca MISSING: %s', (_name, sql) => {
    expect(checkTenantMigrationSql(sql)).toBe('MISSING');
  });
});

describe('wrapInDoBlock', () => {
  it('envuelve, indenta y quita el CREATE SCHEMA de Prisma', () => {
    const sql =
      'CREATE SCHEMA IF NOT EXISTS "public";\n\n-- CreateTable\nCREATE TABLE a (\n  id int\n);\n';
    expect(wrapInDoBlock(sql)).toBe(
      'DO $migration$ BEGIN\n  -- CreateTable\n  CREATE TABLE a (\n    id int\n  );\nEND $migration$;\n',
    );
  });

  it('el resultado pasa la revisión', () => {
    expect(checkTenantMigrationSql(wrapInDoBlock('CREATE TABLE a (id int);'))).toBe('DO_BLOCK');
  });

  it('falla si no queda SQL después de limpiar', () => {
    expect(() => wrapInDoBlock('CREATE SCHEMA IF NOT EXISTS "public";\n')).toThrow(/no tiene SQL/);
    expect(() => wrapInDoBlock('  \n')).toThrow(/no tiene SQL/);
  });

  it('falla si ya está envuelta', () => {
    const wrapped = wrapInDoBlock('CREATE TABLE a (id int);');
    expect(() => wrapInDoBlock(wrapped)).toThrow(/ya está envuelta/);
  });
});

describe('findInvalidMigrations', () => {
  const wrapped = 'DO $migration$ BEGIN\n  SELECT 1;\nEND $migration$;';

  it('devuelve solo las que no tienen DO ni marca, sin contar las legacy', () => {
    const invalid = findInvalidMigrations([
      { name: '20261211220754_tenant_init', sql: 'CREATE TABLE a (id int);' },
      { name: '20261220000000_ok', sql: wrapped },
      { name: '20261221000000_index', sql: '-- no-transaction: concurrently\nSELECT 1;' },
      { name: '20261222000000_bad', sql: 'ALTER TABLE a ADD COLUMN b int;' },
    ]);
    expect(invalid).toEqual(['20261222000000_bad']);
  });

  it('devuelve vacío si no hay migraciones', () => {
    expect(findInvalidMigrations([])).toEqual([]);
  });
});
