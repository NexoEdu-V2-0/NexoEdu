import type { CatalogsResponse, DistrictIndicators, SchoolIndicators } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import { buildDistrictIndicatorsCsv, buildSchoolIndicatorsCsv } from './indicators-csv.rules';
import { buildBlocks, exactCount, maskCount, type MetricPoint } from './indicators.rules';

const CUT = '2026-12-20';
const HEADER = 'Fecha,Indicador,Desglose,Valor,Categoría,Cantidad';

const catalogs: CatalogsResponse = {
  documentTypes: [],
  genders: [{ code: 'F', name: 'Femenino' }],
  grades: [{ code: '9', name: 'Noveno' }],
  localities: [{ id: 1, code: 'RS', name: 'Riomar' }],
  neighborhoods: [{ id: 7, localityId: 1, code: 'B7', name: '=Barrio raro' }],
};

const row = (dimensionKey: string, dimensionValue: string, value: number): MetricPoint => ({
  date: CUT,
  metricKey: 'students_total',
  category: 'all',
  dimensionKey,
  dimensionValue,
  value,
});

const rows = [
  row('all', 'all', 12),
  row('grade', '9', 9),
  row('grade', 'alumni', 3),
  row('neighborhood', '7', 12),
  row('neighborhood', 'unknown', 2),
];

function blocks<N>(show: (count: number) => N) {
  return buildBlocks({
    totals: rows.filter((r) => r.dimensionKey === 'all'),
    cut: rows,
    dates: [CUT],
    show,
    neighborhoodIds: null,
  }).blocks;
}

const range = { from: '2026-10-01', to: CUT, lastMetricDate: CUT, campaigns: [] };

describe('buildSchoolIndicatorsCsv', () => {
  const own = blocks(exactCount);
  const school: SchoolIndicators = {
    tenantId: 'colegio',
    ...range,
    ...own,
    graduates: { ...own.graduates, byGroup: [] },
  };
  const lines = buildSchoolIndicatorsCsv(school, catalogs).split('\r\n');

  it('pone una fila por número, con los nombres de los catálogos', () => {
    expect(lines[0]).toBe(HEADER);
    expect(lines).toContain(`${CUT},Estudiantes,Total,,,12`);
    expect(lines).toContain(`${CUT},Estudiantes,Grado,Noveno,,9`);
    expect(lines).toContain(`${CUT},Estudiantes,Grado,Egresados,,3`);
    expect(lines).toContain(`${CUT},Estudiantes,Barrio,Sin dato,,2`);
  });

  it('escapa las celdas que Excel leería como fórmula', () => {
    expect(lines).toContain(`${CUT},Estudiantes,Barrio,"'=Barrio raro",,12`);
  });

  it('sin cortes entrega los encabezados y ninguna serie', () => {
    const empty = buildBlocks({
      totals: [],
      cut: [],
      dates: [],
      show: exactCount,
      neighborhoodIds: null,
    }).blocks;
    const csv = buildSchoolIndicatorsCsv(
      {
        ...school,
        ...empty,
        graduates: { ...empty.graduates, byGroup: [] },
        lastMetricDate: null,
      },
      catalogs,
    );
    expect(csv).toBe(`${HEADER}\r\n`);
  });
});

describe('buildDistrictIndicatorsCsv', () => {
  it('escribe "menos de 5" en los conteos ocultos, también por colegio', () => {
    const district: DistrictIndicators = {
      ...range,
      ...blocks(maskCount),
      localityId: null,
      campaignId: null,
      activeSchools: 1,
      schools: [
        {
          tenantId: 'colegio',
          name: 'Colegio, sede norte',
          locality: { id: 1, name: 'Riomar' },
          lastMetricDate: CUT,
          studentsTotal: 'LT5',
          alumni: 0,
          freshness: { GREEN: 'LT5', YELLOW: 0, RED: 0 },
          graduates: { eligible: 0, enrolled: 0, updated: 0 },
          alumniOccupation: { STUDYING: 0, WORKING: 0, BOTH: 0, NEITHER: 0, UNKNOWN: 0 },
          campaign: null,
        },
      ],
    };
    const lines = buildDistrictIndicatorsCsv(district, catalogs).split('\r\n');

    expect(lines).toContain(`${CUT},Estudiantes,Grado,Egresados,,menos de 5`);
    expect(lines).toContain(`${CUT},Estudiantes,Colegio,"Colegio, sede norte",,menos de 5`);
    expect(lines).toContain(
      `${CUT},Vigencia de los datos,Colegio,"Colegio, sede norte",Al día,menos de 5`,
    );
  });
});
