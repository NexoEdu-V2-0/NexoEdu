import { describe, expect, it } from 'vitest';
import {
  PROVISIONING_REFETCH_MS,
  parseTenantListParams,
  toTenantListQuery,
  provisioningRefetchInterval,
  tenantAdminActions,
  totalPages,
  updateListPage,
  updateListPageSize,
  updateListSearch,
} from './tenants.rules';

describe('provisioningRefetchInterval', () => {
  it('refresca cada 3 s solo mientras el colegio está en PROVISIONING', () => {
    expect(provisioningRefetchInterval('PROVISIONING')).toBe(PROVISIONING_REFETCH_MS);
    expect(PROVISIONING_REFETCH_MS).toBe(3000);
  });

  it.each(['ACTIVE', 'ERROR', 'INACTIVE', undefined] as const)('no refresca con %s', (status) => {
    expect(provisioningRefetchInterval(status)).toBe(false);
  });
});

describe('parseTenantListParams', () => {
  it('sin parámetros pide la primera página', () => {
    expect(parseTenantListParams(new URLSearchParams())).toEqual({
      page: 1,
      pageSize: 20,
    });
  });

  it('lee página, búsqueda, estado y localidad', () => {
    const search = new URLSearchParams('page=3&search=%20prado%20&status=ERROR&localityId=5');
    expect(parseTenantListParams(search)).toEqual({
      page: 3,
      pageSize: 20,
      search: 'prado',
      status: 'ERROR',
      localityId: 5,
    });
  });

  it('ignora valores que no tienen sentido', () => {
    const search = new URLSearchParams('page=-2&search=%20&status=BORRADO&localityId=abc');
    expect(parseTenantListParams(search)).toEqual({ page: 1, pageSize: 20 });
  });
});

describe('updateListSearch', () => {
  it('cambia el filtro y vuelve a la página 1', () => {
    const next = updateListSearch(new URLSearchParams('page=4&status=ACTIVE'), {
      localityId: '2',
    });
    expect(next.toString()).toBe('status=ACTIVE&localityId=2');
  });

  it('quita el filtro cuando llega vacío', () => {
    const next = updateListSearch(new URLSearchParams('search=demo&status=ACTIVE'), {
      search: '',
    });
    expect(next.toString()).toBe('status=ACTIVE');
  });
});

describe('página y cantidad en la URL', () => {
  it('cambiar de página conserva los filtros', () => {
    const current = new URLSearchParams('status=ERROR&pageSize=50');
    expect(updateListPage(current, 3).toString()).toBe('status=ERROR&pageSize=50&page=3');
  });

  it('cambiar la cantidad vuelve a la página 1 y no escribe la de siempre', () => {
    const current = new URLSearchParams('status=ERROR&page=3');
    expect(updateListPageSize(current, 50).toString()).toBe('status=ERROR&pageSize=50');
    expect(updateListPageSize(current, 20).toString()).toBe('status=ERROR');
  });
});

describe('totalPages', () => {
  it('redondea hacia arriba y nunca da menos de 1', () => {
    expect(totalPages(41, 20)).toBe(3);
    expect(totalPages(40, 20)).toBe(2);
    expect(totalPages(0, 20)).toBe(1);
  });
});

describe('toTenantListQuery', () => {
  it('arma el query string sin los filtros vacíos', () => {
    expect(toTenantListQuery({ page: 1, pageSize: 20, search: 'prado', status: undefined })).toBe(
      'page=1&pageSize=20&search=prado',
    );
  });

  it('codifica el texto de búsqueda', () => {
    expect(toTenantListQuery({ page: 1, pageSize: 20, search: 'San José & Cía' })).toBe(
      'page=1&pageSize=20&search=San+Jos%C3%A9+%26+C%C3%ADa',
    );
  });
});

describe('tenantAdminActions', () => {
  it('a un admin activo solo se le puede desactivar', () => {
    expect(tenantAdminActions('ACTIVE')).toEqual(['deactivate']);
  });

  it('a uno pendiente se le reenvía la invitación o se desactiva', () => {
    expect(tenantAdminActions('PENDING_ACTIVATION')).toEqual(['resend', 'deactivate']);
  });

  it('a uno desactivado solo se le puede activar', () => {
    expect(tenantAdminActions('DISABLED')).toEqual(['activate']);
  });
});
