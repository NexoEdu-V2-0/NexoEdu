import { describe, expect, it } from 'vitest';
import {
  ageRangeLabel,
  campaignDates,
  campaignDisplayStatus,
  endOfBogotaDay,
  parseCampaignFilters,
  toCampaignListQuery,
  toCampaignPage,
  scopeLabel,
  toBogotaDay,
  toggleFieldGroup,
} from './campaigns.rules';
import { buildCampaign } from './testing';

const NOW = new Date('2026-12-21T15:00:00.000Z');

describe('campaignDisplayStatus', () => {
  it('una activa con inicio futuro es programada', () => {
    const upcoming = buildCampaign({ startsAt: '2027-01-10T05:00:00.000Z' });
    expect(campaignDisplayStatus(upcoming, NOW)).toBe('UPCOMING');
    expect(campaignDisplayStatus(buildCampaign(), NOW)).toBe('ACTIVE');
  });

  it('un borrador con inicio futuro sigue siendo borrador', () => {
    const draft = buildCampaign({ status: 'DRAFT', startsAt: '2027-01-10T05:00:00.000Z' });
    expect(campaignDisplayStatus(draft, NOW)).toBe('DRAFT');
  });
});

describe('fechas', () => {
  it('usa el día de Bogotá, no el de UTC', () => {
    expect(toBogotaDay('2027-02-01T04:59:59.000Z')).toBe('2027-01-31');
    expect(endOfBogotaDay('2027-01-31')).toBe('2027-02-01T04:59:59.000Z');
  });

  it('muestra el rango, o que no cierra', () => {
    const { startsAt, endsAt } = buildCampaign();
    expect(campaignDates(startsAt, endsAt)).toBe('12/12/2026 – 31/01/2027');
    expect(campaignDates(startsAt, null)).toBe('Sin fecha de cierre');
  });
});

describe('lista', () => {
  it('manda a la API solo los filtros con valor', () => {
    const filters = parseCampaignFilters(new URLSearchParams('page=2&pageSize=50'));
    expect(toCampaignListQuery(filters)).toBe('page=2&pageSize=50');
    expect(toCampaignListQuery({ ...filters, search: 'censo', status: 'UPCOMING' })).toBe(
      'page=2&pageSize=50&search=censo&status=UPCOMING',
    );
  });

  // TODO(campaign-pagination): borrar junto con `toCampaignPage`.
  it('si la API manda a Graduados entre las demás, la saca de la lista', () => {
    const system = buildCampaign({ id: 'g', isSystemCampaign: true, title: 'Graduados' });
    const page = { items: [buildCampaign(), system], total: 2, page: 1, pageSize: 20 };
    expect(toCampaignPage(page)).toMatchObject({
      items: [{ id: 'c1' }],
      total: 1,
      systemCampaign: { id: 'g' },
    });
  });

  it('ignora filtros inválidos de la URL', () => {
    expect(parseCampaignFilters(new URLSearchParams('status=OTRO&page=-2'))).toEqual({
      search: '',
      status: '',
      page: 1,
      pageSize: 20,
    });
  });
});

describe('toggleFieldGroup', () => {
  it('pedir la localidad pide también el barrio, y quitar el barrio quita la localidad', () => {
    const both = toggleFieldGroup([], ['localityId'], true);
    expect(both).toEqual(['localityId', 'neighborhoodId']);
    expect(toggleFieldGroup(both, ['neighborhoodId'], false)).toEqual([]);
  });
});

describe('textos del alcance', () => {
  const district = (overrides: object) =>
    buildCampaign({ origin: 'DISTRICT', ...overrides }) as Parameters<typeof scopeLabel>[0];

  it('resume a qué colegios llega', () => {
    const localities = [
      { id: 1, code: 'RIO', name: 'Riomar' },
      { id: 2, code: 'SO', name: 'Suroriente' },
    ];
    expect(scopeLabel(district({ scope: 'ALL' }), localities)).toBe('Todos los colegios');
    expect(scopeLabel(district({ scope: 'TENANTS', scopeTenantIds: ['x'] }), localities)).toBe(
      '1 colegio',
    );
    expect(
      scopeLabel(district({ scope: 'LOCALITIES', scopeLocalityIds: [1, 2] }), localities),
    ).toBe('Riomar y Suroriente');
  });

  it('resume las edades', () => {
    expect(ageRangeLabel({ minAge: 14, maxAge: 18 })).toBe('14 a 18 años');
    expect(ageRangeLabel({ minAge: 14 })).toBe('Desde 14 años');
    expect(ageRangeLabel({})).toBe('Todas');
  });
});
