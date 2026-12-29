import { describe, expect, it } from 'vitest';
import {
  indicatorValue,
  mapShade,
  mapValueText,
  neighborhoodRows,
  occupationRatio,
  parseDistrictFilters,
  scaleStep,
  visibleSchools,
  numericSeries,
} from './district.rules';
import { buildDistrictIndicators } from './district.testing';

const NOW = new Date('2026-12-22T15:00:00.000Z');
const localities = [
  { id: 4, name: 'Suroriente', code: 'suroriente' },
  { id: 5, name: 'Riomar', code: 'riomar' },
];
const neighborhoods = [
  { id: 12, localityId: 4, name: 'Zona sin datos', code: 'zona-sin-datos' },
  { id: 11, localityId: 5, name: 'Villa Country', code: 'villa-country' },
  { id: 10, localityId: 4, name: 'Rebolo', code: 'rebolo' },
];

describe('parseDistrictFilters', () => {
  it('ignora una localidad que no es un número', () => {
    const filters = (url: string) => parseDistrictFilters(new URLSearchParams(url), NOW);
    expect(filters('localityId=abc')).toEqual({ from: '2026-09-24', to: '2026-12-22' });
    expect(filters('localityId=5&campaignId=c1&period=30')).toEqual({
      from: '2026-11-23',
      to: '2026-12-22',
      localityId: 5,
      campaignId: 'c1',
    });
  });
});

describe('occupationRatio', () => {
  const counts = { STUDYING: 10, WORKING: 'LT5', BOTH: 0, NEITHER: 5, UNKNOWN: 80 } as const;

  it('usa los que respondieron aunque otra ocupación venga oculta', () => {
    expect(occupationRatio(counts, 'NEITHER', 100)).toBe(0.25);
    expect(occupationRatio(counts, 'WORKING', 100)).toBeNull();
    expect(occupationRatio(counts, 'NEITHER', 'LT5')).toBeNull();
  });
});

describe('neighborhoodRows', () => {
  it('trae todos los barrios del catálogo, y sin porcentaje los ocultos o vacíos', () => {
    const rows = neighborhoodRows(buildDistrictIndicators(), neighborhoods, localities);
    expect(rows.map((row) => [row.name, row.locality, row.students, row.updated])).toEqual([
      ['Rebolo', 'Suroriente', 1500, 0.41],
      ['Villa Country', 'Riomar', 'LT5', null],
      ['Zona sin datos', 'Suroriente', 0, null],
    ]);
    expect(rows[0]?.neither).toBe(0.125);
    expect(indicatorValue(rows[0]!, 'updated')).toBe(41);
    expect(indicatorValue(rows[1]!, 'students')).toBeNull();
  });

  it('con una localidad elegida deja solo sus barrios', () => {
    const data = buildDistrictIndicators({ localityId: 5 });
    expect(neighborhoodRows(data, neighborhoods, localities).map((row) => row.id)).toEqual([11]);
  });
});

describe('scaleStep', () => {
  it('el corte pertenece a la clase de arriba', () => {
    expect([39, 40, 69, 70].map((value) => scaleStep('updated', value))).toEqual([0, 1, 3, 4]);
  });
});

describe('mapShade', () => {
  const [rebolo, villaCountry, empty] = neighborhoodRows(
    buildDistrictIndicators(),
    neighborhoods,
    localities,
  );

  it('distingue la escala, lo oculto y lo que no tiene datos', () => {
    expect(mapShade(rebolo!, 'updated')).toBe(1);
    expect(mapShade(villaCountry!, 'updated')).toBe('hidden');
    expect(mapShade(empty!, 'students')).toBe('empty');
    // Tiene estudiantes, pero ningún egresado respondió: no hay nada que ocultar.
    expect(mapShade({ ...rebolo!, neither: null }, 'neither')).toBe('empty');
    expect(mapShade({ ...rebolo!, neither: null, neitherHidden: true }, 'neither')).toBe('hidden');
  });

  it('el texto nunca dice un conteo menor que 5', () => {
    expect(mapValueText(rebolo!, 'updated')).toBe('41 % con datos actualizados');
    expect(mapValueText(rebolo!, 'students')).toBe('1.500 estudiantes');
    expect(mapValueText(villaCountry!, 'neither')).toBe('Menos de 5 estudiantes');
    expect(mapValueText(empty!, 'updated')).toBe('Sin datos');
  });
});

describe('visibleSchools', () => {
  const { schools } = buildDistrictIndicators();
  const ids = (search: string, sort: string) =>
    visibleSchools(schools, search, sort).map((school) => school.tenantId);

  it('deja al final los que no tienen porcentaje, en los dos sentidos', () => {
    expect(ids('', '-updated')).toEqual(['t1', 't2', 't3']);
    expect(ids('', 'updated')).toEqual(['t2', 't1', 't3']);
  });

  it('ordena por conteo con los "menos de 5" abajo y busca sin tildes', () => {
    expect(ids('', 'students')).toEqual(['t3', 't1', 't2']);
    expect(ids('tecnica', 'name')).toEqual(['t2']);
  });
});

describe('numericSeries', () => {
  it('salta los cortes con algún conteo oculto', () => {
    const counts = { GREEN: 80, YELLOW: 20, RED: 10 };
    expect(
      numericSeries([
        { date: '2026-12-21', counts: { ...counts, RED: 'LT5' } },
        { date: '2026-12-22', counts },
      ]),
    ).toEqual([{ date: '2026-12-22', counts }]);
  });
});
