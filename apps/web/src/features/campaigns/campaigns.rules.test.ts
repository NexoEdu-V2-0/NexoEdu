import { describe, expect, it } from 'vitest';
import {
  ageRangeLabel,
  campaignDates,
  campaignDisplayStatus,
  countOpenCampaigns,
  endOfBogotaDay,
  filterCampaigns,
  parseCampaignFilters,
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

describe('tipo de campaña', () => {
  const health = buildCampaign({ id: 'h', category: 'HEALTH' });

  it('filtra por tipo y lee solo tipos válidos de la URL', () => {
    const filtered = filterCampaigns(
      [buildCampaign({ id: 'a' }), health],
      { search: '', status: '', category: 'HEALTH' },
      NOW,
    );
    expect(filtered).toEqual([health]);
    expect(parseCampaignFilters(new URLSearchParams('category=HEALTH')).category).toBe('HEALTH');
    expect(parseCampaignFilters(new URLSearchParams('category=otra')).category).toBe('');
  });
});

describe('lista', () => {
  const campaigns = [
    buildCampaign({ id: 'a' }),
    buildCampaign({ id: 'b', status: 'DRAFT', title: 'Egresados' }),
    buildCampaign({ id: 'c', status: 'CLOSED' }),
    buildCampaign({ id: 'g', isSystemCampaign: true, endsAt: null, title: 'Graduados' }),
  ];

  it('el tope cuenta borradores y activas, sin cerradas ni Graduados', () => {
    expect(countOpenCampaigns(campaigns)).toBe(2);
  });

  it('filtra por título y estado, y deja a Graduados por fuera', () => {
    const ids = (search: string, status: 'DRAFT' | 'CLOSED' | '') =>
      filterCampaigns(campaigns, { search, status }, NOW).map(({ id }) => id);
    expect(ids('', '')).toEqual(['a', 'b', 'c']);
    expect(ids('EGRES', '')).toEqual(['b']);
    expect(ids('', 'CLOSED')).toEqual(['c']);
  });

  it('ignora filtros inválidos de la URL', () => {
    expect(parseCampaignFilters(new URLSearchParams('status=OTRO&page=-2'))).toEqual({
      search: '',
      status: '',
      category: '',
      page: 1,
    });
  });
});

describe('toggleFieldGroup', () => {
  it('al tocar otro dato suelta los campos viejos de ocupación', () => {
    const next = toggleFieldGroup(
      ['occupationStatus', 'occupationPlace', 'occupationSince', 'studyPlace'],
      ['phone'],
      true,
    );
    expect(next).toEqual(['occupationStatus', 'studyPlace', 'phone']);
  });

  it('pedir la localidad pide también el barrio, y quitar el barrio quita la localidad', () => {
    const both = toggleFieldGroup([], ['localityId'], true);
    expect(both).toEqual(['localityId', 'neighborhoodId']);
    expect(toggleFieldGroup(both, ['neighborhoodId'], false)).toEqual([]);
  });
});

describe('textos del alcance', () => {
  const district = (overrides: object) =>
    buildCampaign({ origin: 'DISTRICT', ...overrides }) as Parameters<typeof scopeLabel>[0];

  it('resume a qué instituciones llega', () => {
    const localities = [
      { id: 1, code: 'RIO', name: 'Riomar' },
      { id: 2, code: 'SO', name: 'Suroriente' },
    ];
    expect(scopeLabel(district({ scope: 'ALL' }), localities)).toBe('Todas las instituciones');
    expect(scopeLabel(district({ scope: 'TENANTS', scopeTenantIds: ['x'] }), localities)).toBe(
      '1 institución',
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
