import { describe, expect, it } from 'vitest';
import {
  activeCampaignsHint,
  countText,
  cutoffDelayDays,
  freshnessTrend,
  gradeLabel,
  missingOf,
  parsePeriod,
  periodRange,
  ratioOf,
  ratioText,
  respondentsOf,
  sortGrades,
  toIndicatorsSearch,
  trendChange,
} from './indicators.rules';
import { buildSchoolIndicators } from './testing';

// 22 dic a las 11 p. m. en Bogotá: en UTC ya es 23.
const LATE_NIGHT = new Date('2026-12-23T04:00:00.000Z');

describe('periodo', () => {
  it('cuenta el día de hoy en Bogotá, no en UTC', () => {
    expect(periodRange('30', LATE_NIGHT)).toEqual({ from: '2026-11-23', to: '2026-12-22' });
    expect(periodRange('90', LATE_NIGHT).from).toBe('2026-09-24');
  });

  it('un periodo que no existe en la URL queda en 90 días', () => {
    expect(parsePeriod(new URLSearchParams('period=365'))).toBe('365');
    expect(parsePeriod(new URLSearchParams('period=9999'))).toBe('90');
  });

  it('mide el atraso del corte en días de Bogotá', () => {
    expect(cutoffDelayDays('2026-12-22', LATE_NIGHT)).toBe(0);
    expect(cutoffDelayDays('2026-12-20', LATE_NIGHT)).toBe(2);
  });

  it('no manda filtros vacíos', () => {
    expect(toIndicatorsSearch({ from: '2026-12-01', localityId: undefined, campaignId: '' })).toBe(
      'from=2026-12-01',
    );
  });
});

describe('conteos y porcentajes', () => {
  it('un conteo oculto sale como "menos de 5" y su porcentaje como "—"', () => {
    expect(countText('LT5')).toBe('menos de 5');
    expect(countText(1240)).toBe('1.240');
    expect(ratioText(ratioOf('LT5', 100))).toBe('—');
    expect(ratioText(ratioOf(3, 'LT5'))).toBe('—');
    expect(missingOf('LT5', 2)).toBeNull();
  });

  it('sin total no hay porcentaje, y nunca pasa de 100 %', () => {
    expect(ratioOf(0, 0)).toBeNull();
    expect(ratioText(ratioOf(12, 10))).toBe('100 %');
    expect(missingOf(10, 12)).toBe(0);
  });

  it('los que no respondieron no cuentan en el total de ocupación', () => {
    const counts = { STUDYING: 10, WORKING: 5, BOTH: 5, NEITHER: 0, UNKNOWN: 80 };
    expect(respondentsOf(counts)).toBe(20);
    expect(respondentsOf({ ...counts, BOTH: 'LT5' })).toBeNull();
  });
});

describe('semáforo y campañas', () => {
  it('calcula el cambio del periodo y salta los días sin estudiantes', () => {
    const empty = { date: '2026-09-01', counts: { GREEN: 0, YELLOW: 0, RED: 0 } };
    const points = freshnessTrend([empty, ...buildSchoolIndicators().freshness.series]);
    expect(points.map((point) => point.percent)).toEqual([61, 68]);
    expect(trendChange(points)).toBe('+7 puntos');
    expect(trendChange(points.slice(1))).toBeNull();
  });

  it('ordena los grados de 11 hacia abajo, con egresados y sin dato al final', () => {
    const values = ['alumni', '2', 'unknown', '11', '10'].map((value) => ({ value }));
    expect(sortGrades(values).map(({ value }) => gradeLabel(value))).toEqual([
      '11°',
      '10°',
      '2°',
      'Egresados',
      'Sin dato',
    ]);
  });

  it('solo cuenta las campañas abiertas', () => {
    expect(activeCampaignsHint(buildSchoolIndicators().campaigns)).toBe(
      '1 distrital · 0 institucionales',
    );
  });
});
