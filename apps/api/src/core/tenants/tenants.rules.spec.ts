import { describe, expect, it } from 'vitest';
import { TENANT_SCHEMA_PATTERN } from '../../tenant-platform/migrations/tenant-migration.rules';
import {
  buildSlug,
  changedTenantFields,
  decideAdminStatusAction,
  decideTenantStatusAction,
  statusOnReactivation,
  uniqueAdmins,
  newSchemaName,
  parseTenantSort,
  toTenantDetail,
  toTenantSummary,
  toSchoolInfo,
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
  const row = {
    id: 't-1',
    name: 'IED Prueba',
    daneCode: '108001000001',
    status: 'PROVISIONING' as const,
    createdAt: new Date('2026-12-11T10:00:00Z'),
    logoKey: null,
    neighborhood: { locality: { id: 3, name: 'Norte-Centro Histórico' } },
  };

  it('arma la localidad desde el barrio y la fecha en ISO', () => {
    const summary = toTenantSummary(row, null);
    expect(summary).toEqual({
      id: 't-1',
      name: 'IED Prueba',
      daneCode: '108001000001',
      status: 'PROVISIONING',
      locality: { id: 3, name: 'Norte-Centro Histórico' },
      createdAt: '2026-12-11T10:00:00.000Z',
      logoUrl: null,
    });
  });

  it('pone la URL firmada que recibe y nunca la clave', () => {
    const key = 'logos/t-1/imagen.webp';
    const summary = toTenantSummary({ ...row, logoKey: key }, '/api/files/firmada');
    expect(summary.logoUrl).toBe('/api/files/firmada');
    expect(summary).not.toHaveProperty('logoKey');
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
    logoKey: null,
    neighborhood: { id: 12, name: 'Altos de Riomar', locality: { id: 1, name: 'Riomar' } },
    principalName: null,
    address: 'Calle 1 # 2-3',
    phone: '6050000000',
    email: 'contacto@colegio.edu.co',
    website: null,
    schemaName: 'tenant_0123456789ab',
    schemaVersion: '20261211220754_tenant_init',
    provisioningError: 'Mensaje viejo de un intento anterior.',
    memberships: [
      { user: { id: 'u-1', email: 'rectoria@colegio.edu.co', status: 'ACTIVE' as const } },
    ],
  };

  it('arma el detalle sin exponer el nombre del schema', () => {
    const detail = toTenantDetail(tenant, 42, null);
    expect(detail).toEqual({
      id: 't-1',
      name: 'IED Prueba',
      daneCode: '108001000001',
      status: 'ACTIVE',
      locality: { id: 1, name: 'Riomar' },
      createdAt: '2026-12-11T10:00:00.000Z',
      logoUrl: null,
      neighborhood: { id: 12, name: 'Altos de Riomar' },
      principalName: null,
      address: 'Calle 1 # 2-3',
      phone: '6050000000',
      email: 'contacto@colegio.edu.co',
      website: null,
      admins: [{ id: 'u-1', email: 'rectoria@colegio.edu.co', status: 'ACTIVE' }],
      studentCount: 42,
      schemaVersion: '20261211220754_tenant_init',
      provisioningError: null,
    });
    expect(JSON.stringify(detail)).not.toContain('tenant_0123456789ab');
  });

  it('solo muestra el error de preparación si el colegio está en ERROR', () => {
    const detail = toTenantDetail({ ...tenant, status: 'ERROR' }, 0, null);
    expect(detail.provisioningError).toBe('Mensaje viejo de un intento anterior.');
  });
});

describe('uniqueAdmins', () => {
  const user = (id: string, status: 'ACTIVE' | 'DISABLED') => ({
    user: { id, email: `${id}@example.test`, status },
  });

  it('deja una sola entrada por usuario, en el orden de la primera aparición', () => {
    const admins = uniqueAdmins([
      user('a', 'ACTIVE'),
      user('b', 'DISABLED'),
      user('a', 'ACTIVE'),
      user('b', 'DISABLED'),
    ]);
    expect(admins).toEqual([
      { id: 'a', email: 'a@example.test', status: 'ACTIVE' },
      { id: 'b', email: 'b@example.test', status: 'DISABLED' },
    ]);
  });

  it('sin membresías devuelve una lista vacía', () => {
    expect(uniqueAdmins([])).toEqual([]);
  });
});

describe('decideAdminStatusAction', () => {
  const state = (hasActiveHere: boolean, hasActiveElsewhere: boolean) => ({
    hasActiveHere,
    hasActiveElsewhere,
  });

  it('desactivar a un admin activo aquí lo desactiva', () => {
    expect(decideAdminStatusAction({ requested: 'DISABLED', ...state(true, false) })).toBe(
      'DEACTIVATE',
    );
  });

  it('desactivar a quien ya no es admin activo aquí no hace nada', () => {
    expect(decideAdminStatusAction({ requested: 'DISABLED', ...state(false, false) })).toBe('NONE');
    expect(decideAdminStatusAction({ requested: 'DISABLED', ...state(false, true) })).toBe('NONE');
  });

  it('reactivar a quien ya está activo aquí no hace nada', () => {
    expect(decideAdminStatusAction({ requested: 'ACTIVE', ...state(true, false) })).toBe('NONE');
  });

  it('reactivar a quien administra otro colegio se bloquea', () => {
    expect(decideAdminStatusAction({ requested: 'ACTIVE', ...state(false, true) })).toBe(
      'BLOCKED_BY_OTHER_TENANT',
    );
  });

  it('reactivar a un admin desactivado sin otro colegio lo reactiva', () => {
    expect(decideAdminStatusAction({ requested: 'ACTIVE', ...state(false, false) })).toBe(
      'REACTIVATE',
    );
  });
});

describe('statusOnReactivation', () => {
  it('con contraseña vuelve a ACTIVE y sin ella a PENDING_ACTIVATION', () => {
    expect(statusOnReactivation(true)).toBe('ACTIVE');
    expect(statusOnReactivation(false)).toBe('PENDING_ACTIVATION');
  });
});

describe('changedTenantFields', () => {
  const current = {
    name: 'IED Prueba',
    neighborhood: { id: 5 },
    principalName: null,
    address: 'Calle 1 # 2-3',
    phone: null,
    email: 'contacto@colegio.edu.co',
    website: null,
  };

  it('devuelve solo lo que llegó y es distinto', () => {
    expect(
      changedTenantFields(current, { name: 'IED Nueva', neighborhoodId: 5, phone: '3001234567' }),
    ).toEqual({ name: 'IED Nueva', phone: '3001234567' });
  });

  it('null borra un dato que existía, y no cuenta si ya estaba vacío', () => {
    expect(changedTenantFields(current, { address: null, website: null })).toEqual({
      address: null,
    });
  });

  it('sin campos o con los mismos valores no hay cambios', () => {
    expect(changedTenantFields(current, {})).toEqual({});
    expect(changedTenantFields(current, { name: 'IED Prueba', email: current.email })).toEqual({});
  });
});

describe('decideTenantStatusAction', () => {
  it('cambia entre ACTIVE e INACTIVE', () => {
    expect(decideTenantStatusAction('ACTIVE', 'INACTIVE')).toBe('CHANGE');
    expect(decideTenantStatusAction('INACTIVE', 'ACTIVE')).toBe('CHANGE');
  });

  it('pedir el estado actual no hace nada', () => {
    expect(decideTenantStatusAction('ACTIVE', 'ACTIVE')).toBe('NONE');
    expect(decideTenantStatusAction('INACTIVE', 'INACTIVE')).toBe('NONE');
  });

  it.each(['PROVISIONING', 'ERROR'] as const)('un colegio en %s se rechaza', (status) => {
    expect(decideTenantStatusAction(status, 'ACTIVE')).toBe('CONFLICT');
    expect(decideTenantStatusAction(status, 'INACTIVE')).toBe('CONFLICT');
  });
});

describe('toSchoolInfo', () => {
  it('devuelve solo los campos del contrato, sin la clave del logo ni datos internos', () => {
    const contact = {
      name: 'IED Ficticia',
      principalName: null,
      address: null,
      phone: '3000000000',
      email: null,
      website: null,
    };
    const row = {
      ...contact,
      logoKey: 'logos/t1/abc.webp',
      daneCode: '108001000001',
      neighborhood: { id: 7, name: 'Barrio de prueba' },
    };
    expect(toSchoolInfo(row, 'url-firmada')).toStrictEqual({
      ...contact,
      neighborhood: { id: 7, name: 'Barrio de prueba' },
      logoUrl: 'url-firmada',
    });
  });
});
