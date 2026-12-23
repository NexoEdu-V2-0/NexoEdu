import type { SchoolIndicators } from '@nexoedu/shared';

/** Indicadores ficticios de un colegio; cada prueba cambia solo lo que le importa. */
export function buildSchoolIndicators(overrides: Partial<SchoolIndicators> = {}): SchoolIndicators {
  const stages = { eligible: 120, enrolled: 100, updated: 85 };
  return {
    tenantId: 't1',
    from: '2026-09-24',
    to: '2026-12-22',
    lastMetricDate: '2026-12-22',
    studentsTotal: {
      latest: 1240,
      series: [],
      byGrade: [],
      byGender: [],
      byLocality: [],
      byNeighborhood: [],
    },
    studentsByStatus: {
      latest: { ACTIVE: 930, ALUMNI: 310, INACTIVE: 12 },
      series: [],
      byLocality: [],
      byNeighborhood: [],
    },
    freshness: {
      latest: { GREEN: 843, YELLOW: 210, RED: 187 },
      series: [
        { date: '2026-09-24', counts: { GREEN: 61, YELLOW: 20, RED: 19 } },
        { date: '2026-12-22', counts: { GREEN: 843, YELLOW: 210, RED: 187 } },
      ],
      byGrade: [
        { value: '10', counts: { GREEN: 66, YELLOW: 22, RED: 12 } },
        { value: '11', counts: { GREEN: 72, YELLOW: 20, RED: 8 } },
        { value: 'alumni', counts: { GREEN: 31, YELLOW: 30, RED: 39 } },
      ],
      byLocality: [],
      byNeighborhood: [],
    },
    graduates: {
      latest: stages,
      series: [],
      byLocality: [],
      byGroup: [{ value: '11A', counts: { eligible: 40, enrolled: 36, updated: 34 } }],
    },
    alumniOccupation: {
      latest: { STUDYING: 73, WORKING: 52, BOTH: 31, NEITHER: 36, UNKNOWN: 118 },
      series: [],
      byGraduationYear: [
        { value: '2025', counts: { STUDYING: 5, WORKING: 5, BOTH: 0, NEITHER: 0, UNKNOWN: 10 } },
      ],
      byLocality: [],
      byNeighborhood: [],
    },
    campaigns: [
      {
        campaignId: 'd1',
        origin: 'DISTRICT',
        title: 'Actualiza tus datos 2027',
        endsAt: '2027-02-01T04:59:59.000Z',
        active: true,
        lastMetricDate: '2026-12-22',
        latest: { eligible: 300, enrolled: 150, updated: 120 },
        series: [],
      },
      {
        campaignId: 'c1',
        origin: 'INSTITUTIONAL',
        title: 'Jornada de egresados',
        endsAt: '2026-12-01T04:59:59.000Z',
        active: false,
        lastMetricDate: '2026-11-30',
        latest: { eligible: 200, enrolled: 190, updated: 180 },
        series: [],
      },
    ],
    ...overrides,
  };
}
