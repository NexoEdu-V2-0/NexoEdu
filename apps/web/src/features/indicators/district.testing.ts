import type { DistrictIndicators, SchoolComparisonRow } from '@nexoedu/shared';

/** Fila ficticia de la comparación de colegios. */
export function buildSchoolRow(overrides: Partial<SchoolComparisonRow> = {}): SchoolComparisonRow {
  return {
    tenantId: 't1',
    name: 'IED Villa Santos',
    locality: { id: 5, name: 'Riomar' },
    lastMetricDate: '2026-12-22',
    studentsTotal: 520,
    alumni: 100,
    freshness: { GREEN: 380, YELLOW: 100, RED: 40 },
    graduates: { eligible: 50, enrolled: 45, updated: 39 },
    alumniOccupation: { STUDYING: 40, WORKING: 20, BOTH: 10, NEITHER: 10, UNKNOWN: 20 },
    campaign: null,
    ...overrides,
  };
}

/** Indicadores ficticios del distrito; cada prueba cambia solo lo que le importa. */
export function buildDistrictIndicators(
  overrides: Partial<DistrictIndicators> = {},
): DistrictIndicators {
  const occupation = { STUDYING: 40, WORKING: 20, BOTH: 10, NEITHER: 10, UNKNOWN: 20 };
  return {
    from: '2026-09-24',
    to: '2026-12-22',
    localityId: null,
    campaignId: null,
    lastMetricDate: '2026-12-22',
    activeSchools: 152,
    studentsTotal: {
      latest: 184300,
      series: [],
      byGrade: [],
      byGender: [],
      byLocality: [{ value: '5', count: 1000 }],
      byNeighborhood: [
        { value: '10', count: 1500 },
        { value: '11', count: 'LT5' },
      ],
    },
    studentsByStatus: {
      latest: { ACTIVE: 143100, ALUMNI: 41200, INACTIVE: 300 },
      series: [],
      byLocality: [{ value: '5', counts: { ACTIVE: 900, ALUMNI: 100, INACTIVE: 0 } }],
      byNeighborhood: [{ value: '10', counts: { ACTIVE: 1400, ALUMNI: 100, INACTIVE: 0 } }],
    },
    freshness: {
      latest: { GREEN: 112400, YELLOW: 40000, RED: 31900 },
      series: [],
      byGrade: [],
      byLocality: [{ value: '5', counts: { GREEN: 720, YELLOW: 200, RED: 80 } }],
      byNeighborhood: [
        { value: '10', counts: { GREEN: 615, YELLOW: 500, RED: 385 } },
        { value: '11', counts: { GREEN: 'LT5', YELLOW: 0, RED: 0 } },
      ],
    },
    graduates: {
      latest: { eligible: 11000, enrolled: 9000, updated: 6380 },
      series: [],
      byLocality: [],
    },
    alumniOccupation: {
      latest: occupation,
      series: [],
      byGraduationYear: [],
      byLocality: [{ value: '5', counts: occupation }],
      byNeighborhood: [{ value: '10', counts: occupation }],
    },
    campaigns: [],
    schools: [
      buildSchoolRow(),
      buildSchoolRow({
        tenantId: 't2',
        name: 'IED Técnica de Rebolo',
        locality: { id: 4, name: 'Suroriente' },
        studentsTotal: 980,
        freshness: { GREEN: 431, YELLOW: 300, RED: 249 },
      }),
      buildSchoolRow({
        tenantId: 't3',
        name: 'IED Nocturna',
        studentsTotal: 'LT5',
        alumni: 0,
        freshness: { GREEN: 'LT5', YELLOW: 0, RED: 0 },
      }),
    ],
    ...overrides,
  };
}
