import { CampaignStatus, MetricKey } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import {
  addMissingTotals,
  describeMetricsError,
  finalCutReference,
  isCampaignMeasured,
  selectSchools,
  type CampaignPeriod,
} from './metrics.rules';

/** Campaña del 1 al 20 de diciembre (hora de Bogotá). */
const campaign = (changes: Partial<CampaignPeriod> = {}): CampaignPeriod => ({
  status: CampaignStatus.ACTIVE,
  startsAt: new Date('2026-12-01T00:00:00-05:00'),
  endsAt: new Date('2026-12-20T23:00:00-05:00'),
  updatedAt: new Date('2026-12-01T00:00:00-05:00'),
  ...changes,
});

describe('addMissingTotals', () => {
  it('completa en cero las categorías sin nadie y no pisa las que ya vienen', () => {
    const real = {
      metricKey: MetricKey.FRESHNESS_BY_LIGHT,
      category: 'RED',
      dimensionKey: 'all',
      dimensionValue: 'all',
      value: 3,
    };
    const rows = addMissingTotals([real]);
    const freshness = rows.filter((row) => row.metricKey === MetricKey.FRESHNESS_BY_LIGHT);
    expect(freshness.map((row) => [row.category, row.value]).sort()).toEqual([
      ['GREEN', 0],
      ['RED', 3],
      ['YELLOW', 0],
    ]);
    // 1 + 3 + 3 + 3 + 5 categorías; campaign_participation no lleva fila total.
    expect(rows).toHaveLength(15);
    expect(rows.some((row) => row.metricKey === MetricKey.CAMPAIGN_PARTICIPATION)).toBe(false);
  });
});

describe('selectSchools', () => {
  const schools = [
    { id: 'hoy', lastMetricDate: '2026-12-22' },
    { id: 'ayer', lastMetricDate: '2026-12-21' },
    { id: 'nunca', lastMetricDate: null },
  ];

  it('`all` toma todos y `missing` solo los que no tienen el día', () => {
    expect(selectSchools(schools, '2026-12-22', 'all')).toHaveLength(3);
    expect(selectSchools(schools, '2026-12-22', 'missing').map((s) => s.id)).toEqual([
      'ayer',
      'nunca',
    ]);
  });
});

describe('finalCutReference', () => {
  it('usa el último corte anterior y, sin cortes, el día antes', () => {
    expect(finalCutReference('2026-12-18', '2026-12-22')).toBe('2026-12-18');
    expect(finalCutReference(null, '2027-01-01')).toBe('2026-12-31');
  });
});

describe('isCampaignMeasured', () => {
  it('mide la que cerró el mismo día del último corte o después', () => {
    expect(isCampaignMeasured(campaign(), '2026-12-21', '2026-12-20')).toBe(true);
    expect(isCampaignMeasured(campaign(), '2026-12-22', '2026-12-21')).toBe(false);
  });

  it('deja por fuera borradores y campañas que empiezan después del día', () => {
    const draft = campaign({ status: CampaignStatus.DRAFT });
    expect(isCampaignMeasured(draft, '2026-12-10', '2026-12-09')).toBe(false);
    expect(isCampaignMeasured(campaign(), '2026-11-30', '2026-11-29')).toBe(false);
  });

  it('cuenta las fechas en Bogotá, no en UTC', () => {
    // 11 p. m. del 20 en Bogotá ya es 21 en UTC.
    expect(isCampaignMeasured(campaign(), '2026-12-22', '2026-12-21')).toBe(false);
  });

  it('una cerrada a mano cierra el día que se editó, no en su fecha programada', () => {
    const closed = campaign({
      status: CampaignStatus.CLOSED,
      updatedAt: new Date('2026-12-05T10:00:00-05:00'),
    });
    expect(isCampaignMeasured(closed, '2026-12-06', '2026-12-05')).toBe(true);
    expect(isCampaignMeasured(closed, '2026-12-07', '2026-12-06')).toBe(false);
  });
});

describe('describeMetricsError', () => {
  it('nunca repite el mensaje del error', () => {
    const error = Object.assign(new Error('SELECT secreto'), { code: 'P2010' });
    expect(describeMetricsError(error)).toBe('Error (P2010)');
    expect(describeMetricsError('texto')).toBe('Error desconocido');
  });
});
