import { describe, expect, it } from 'vitest';
import { TENANT_SCHEMA_PATTERN } from '../../tenant-platform/migrations/tenant-migration.rules';
import {
  buildSlug,
  newSchemaName,
  parseTenantSort,
  toTenantDetail,
  toTenantSummary,
} from './tenants.rules';

describe('newSchemaName', () => {
  it('siempre cumple la regex de los schemas de colegio', () => {
    for (let i = 0; i < 50; i++) expect(newSchemaName()).toMatch(TENANT_SCHEMA_PATTERN);
  });

  it('no repite nombres', () => {
    const names = new Set(Array.from({ length: 200 }, newSchemaName));
    expect(names.size).toBe(200);
  });
});

describe('buildSlug', () => {
  it('quita tildes, mayúsculas y símbolos, y agrega el DANE', () => {
    expect(buildSlug('IED Simón Bolívar (Sede #2)', '108001000001')).toBe(
      'ied-simon-bolivar-sede-2-108001000001',
    );
  });

  it('con un nombre sin letras ni números queda solo el DANE', () => {
    expect(buildSlug('¡¿!!', '108001000001')).toBe('108001000001');
  });

  it('no deja crecer el slug sin límite ni con guiones colgando', () => {
    const slug = buildSlug('a '.repeat(100), '108001000001');
    expect(slug.length).toBeLessThanOrEqual(60 + 13);
    expect(slug).not.toContain('--');
  });

  it('un nombre lleno de guiones no la vuelve lenta (CodeQL)', () => {
    const start = Date.now();
    expect(buildSlug('-'.repeat(100_000) + 'a', '1')).toBe('a-1');
    expect(Date.now() - start).toBeLessThan(200);
  });

  it('ignora intentos de meter rutas o comillas', () => {
    expect(buildSlug('../../etc"; DROP', '1')).toBe('etc-drop-1');
  });
});

describe('toTenantSummary', () => {
  it('arma la localidad desde el barrio y la fecha en ISO', () => {
    const summary = toTenantSummary({
      id: 't-1',
      name: 'IED Prueba',
      daneCode: '108001000001',
      status: 'PROVISIONING',
      createdAt: new Date('2026-12-11T10:00:00Z'),
      neighborhood: { locality: { id: 3, name: 'Norte-Centro Histórico' } },
    });
    expect(summary).toEqual({
      id: 't-1',
      name: 'IED Prueba',
      daneCode: '108001000001',
      status: 'PROVISIONING',
      locality: { id: 3, name: 'Norte-Centro Histórico' },
      createdAt: '2026-12-11T10:00:00.000Z',
    });
  });
});

describe('parseTenantSort', () => {
  it('sin sort ordena por nombre ascendente', () => {
    expect(parseTenantSort()).toEqual({ field: 'name', direction: 'asc' });
    expect(parseTenantSort('')).toEqual({ field: 'name', direction: 'asc' });
  });

  it('lee "campo" como ascendente y "-campo" como descendente', () => {
    expect(parseTenantSort('daneCode')).toEqual({ field: 'daneCode', direction: 'asc' });
    expect(parseTenantSort('-createdAt')).toEqual({ field: 'createdAt', direction: 'desc' });
  });

  it('un campo desconocido cae al orden por nombre en vez de llegar a Prisma', () => {
    expect(parseTenantSort('schemaName')).toEqual({ field: 'name', direction: 'asc' });
    expect(parseTenantSort('-')).toEqual({ field: 'name', direction: 'asc' });
    expect(parseTenantSort('--name')).toEqual({ field: 'name', direction: 'asc' });
  });
});

describe('toTenantDetail', () => {
  const tenant = {
    id: 't-1',
    name: 'IED Prueba',
    daneCode: '108001000001',
    status: 'ACTIVE' as const,
    createdAt: new Date('2026-12-11T10:00:00Z'),
    neighborhood: { locality: { id: 1, name: 'Riomar' } },
    schemaName: 'tenant_0123456789ab',
    schemaVersion: '20261211220754_tenant_init',
    provisioningError: 'Mensaje viejo de un intento anterior.',
    memberships: [
      { user: { id: 'u-1', email: 'rectoria@colegio.edu.co', status: 'ACTIVE' as const } },
    ],
  };

  it('arma el detalle sin exponer el nombre del schema', () => {
    const detail = toTenantDetail(tenant, 42);
    expect(detail).toEqual({
      id: 't-1',
      name: 'IED Prueba',
      daneCode: '108001000001',
      status: 'ACTIVE',
      locality: { id: 1, name: 'Riomar' },
      createdAt: '2026-12-11T10:00:00.000Z',
      admins: [{ id: 'u-1', email: 'rectoria@colegio.edu.co', status: 'ACTIVE' }],
      studentCount: 42,
      schemaVersion: '20261211220754_tenant_init',
      provisioningError: null,
    });
    expect(JSON.stringify(detail)).not.toContain('tenant_0123456789ab');
  });

  it('solo muestra el error de preparación si el colegio está en ERROR', () => {
    const detail = toTenantDetail({ ...tenant, status: 'ERROR' }, 0);
    expect(detail.provisioningError).toBe('Mensaje viejo de un intento anterior.');
  });
});
