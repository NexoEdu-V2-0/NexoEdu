import { describe, expect, it } from 'vitest';
import {
  assertTenantSchemaName,
  formatMigrationReport,
  hasFailures,
  parseAppliedMigrations,
  summarizeMigrationError,
  withSchema,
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
    { schemaName: 'tenant_aaaaaaaaaaaa', result: 'APPLIED', appliedMigrations: ['m1'], error: null },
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
