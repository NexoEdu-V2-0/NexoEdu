import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { CampaignSummary } from '../campaigns/campaigns.service';
import {
  buildBlocks,
  buildCampaigns,
  buildSchoolRows,
  cutDates,
  exactCount,
  maskCount,
  resolveRange,
  type MetricPoint,
} from './indicators.rules';

const row = (
  date: string,
  metricKey: string,
  category: string,
  value: number,
  dimensionKey = 'all',
  dimensionValue = 'all',
): MetricPoint => ({ date, metricKey, category, value, dimensionKey, dimensionValue });

describe('resolveRange', () => {
  it('sin fechas toma los últimos 90 días hasta hoy', () => {
    expect(resolveRange({}, '2026-12-22')).toEqual({ from: '2026-09-24', to: '2026-12-22' });
  });

  it('cuenta el rango desde `to` cuando falta `from`', () => {
    expect(resolveRange({ to: '2026-03-31' }, '2026-12-22').from).toBe('2026-01-01');
  });

  it('acepta un solo día y exactamente 366', () => {
    expect(() => resolveRange({ from: '2026-01-01', to: '2026-01-01' }, 'x')).not.toThrow();
    expect(() => resolveRange({ from: '2028-01-01', to: '2028-12-31' }, 'x')).not.toThrow();
  });

  it.each([
    { from: '2026-02-02', to: '2026-02-01' },
    { from: '2026-01-01', to: '2027-01-02' },
  ])('rechaza $from a $to', (query) => {
    expect(() => resolveRange(query, '2026-12-22')).toThrow(BadRequestException);
  });
});

describe('maskCount', () => {
  it('oculta solo de 1 a 4', () => {
    expect([0, 1, 4, 5].map(maskCount)).toEqual([0, 'LT5', 'LT5', 5]);
  });
});

describe('buildBlocks', () => {
  const totals = [
    row('2026-12-21', 'students_total', 'all', 3),
    row('2026-12-22', 'students_total', 'all', 8),
  ];
  const cut = [
    totals[1] as MetricPoint,
    row('2026-12-22', 'students_total', 'all', 6, 'grade', '10'),
    row('2026-12-22', 'students_total', 'all', 2, 'grade', '2'),
    row('2026-12-22', 'students_total', 'all', 8, 'neighborhood', '7'),
    row('2026-12-22', 'students_total', 'all', 1, 'neighborhood', '9'),
    row('2026-12-22', 'freshness_by_light', 'RED', 2, 'grade', '2'),
  ];
  const input = { totals, cut, dates: cutDates(totals), neighborhoodIds: null };

  it('toma `latest` del último corte, la serie por fecha y ordena los grados como números', () => {
    const { studentsTotal, freshness } = buildBlocks({ ...input, show: exactCount }).blocks;
    expect(studentsTotal.latest).toBe(8);
    expect(studentsTotal.series).toEqual([
      { date: '2026-12-21', value: 3 },
      { date: '2026-12-22', value: 8 },
    ]);
    expect(studentsTotal.byGrade.map((item) => item.value)).toEqual(['2', '10']);
    expect(freshness.byGrade).toEqual([{ value: '2', counts: { GREEN: 0, YELLOW: 0, RED: 2 } }]);
  });

  it('con localidad vacía los cortes que no existen y filtra los barrios', () => {
    const { studentsTotal } = buildBlocks({
      ...input,
      show: maskCount,
      neighborhoodIds: new Set(['9']),
    }).blocks;
    expect(studentsTotal.byGrade).toEqual([]);
    expect(studentsTotal.byNeighborhood).toEqual([{ value: '9', count: 'LT5' }]);
    expect(studentsTotal.series[0]?.value).toBe('LT5');
  });

  it('sin datos deja todo en cero', () => {
    const empty = { ...input, totals: [], cut: [], dates: [], show: exactCount };
    const { blocks } = buildBlocks(empty);
    expect(blocks.studentsTotal).toMatchObject({ latest: 0, series: [], byGrade: [] });
    expect(blocks.freshness.latest).toEqual({ GREEN: 0, YELLOW: 0, RED: 0 });
  });
});

describe('buildCampaigns', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  const summary = (id: string, extra: Partial<CampaignSummary> = {}): CampaignSummary => ({
    id,
    origin: 'DISTRICT',
    title: id,
    startsAt: new Date('2026-12-01T00:00:00Z'),
    endsAt: new Date('2026-12-30T00:00:00Z'),
    status: 'ACTIVE',
    ...extra,
  });
  const participation = (date: string, id: string, value: number) =>
    row(date, 'campaign_participation', 'eligible', value, 'campaign', id);

  it('da a cada campaña su propio último corte y omite las que no tienen cierre', () => {
    const items = buildCampaigns(
      [
        participation('2026-12-20', 'closed', 9),
        participation('2026-12-21', 'open', 6),
        participation('2026-12-22', 'open', 7),
        participation('2026-12-22', 'graduates', 7),
      ],
      [
        summary('open'),
        summary('closed', { status: 'CLOSED', endsAt: new Date('2026-12-20T15:00:00Z') }),
        summary('graduates', { endsAt: null }),
      ],
      now,
      exactCount,
    );
    expect(items.map((i) => [i.campaignId, i.active, i.lastMetricDate, i.latest.eligible])).toEqual(
      [
        ['closed', false, '2026-12-20', 9],
        ['open', true, '2026-12-22', 7],
      ],
    );
  });
});

describe('buildSchoolRows', () => {
  const school = {
    tenantId: 'a',
    name: 'A',
    locality: { id: 1, name: 'Riomar' },
    lastMetricDate: '2026-12-22',
  };

  it('oculta los conteos pequeños y usa el último valor de la campaña', () => {
    const own = (point: MetricPoint) => ({ ...point, tenantId: 'a' });
    const [result] = buildSchoolRows(
      [school],
      [own(row('2026-12-22', 'students_by_status', 'ALUMNI', 3))],
      [
        own(row('2026-12-20', 'campaign_participation', 'eligible', 9, 'campaign', 'c')),
        own(row('2026-12-21', 'campaign_participation', 'eligible', 12, 'campaign', 'c')),
      ],
    );
    expect(result).toMatchObject({ alumni: 'LT5', studentsTotal: 0 });
    expect(result?.campaign).toEqual({ eligible: 12, enrolled: 0, updated: 0 });
    expect(buildSchoolRows([school], [], [])[0]?.campaign).toBeNull();
  });
});
