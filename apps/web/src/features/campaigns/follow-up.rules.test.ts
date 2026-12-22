import type { CampaignFollowUpStudent } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import { parseFollowUpFilters, progressParts, updatedOnLabel } from './follow-up.rules';

describe('progressParts', () => {
  it('separa a los inscritos sin actualizar de los que ni se inscribieron', () => {
    const parts = progressParts({ eligible: 412, enrolled: 62, updated: 239, missing: 173 });
    expect(parts.map(({ count }) => count)).toEqual([239, 62, 111]);
    expect(parts.reduce((sum, { ratio }) => sum + ratio, 0)).toBeCloseTo(1);
  });

  it('sin elegibles no divide por cero', () => {
    const parts = progressParts({ eligible: 0, enrolled: 0, updated: 0, missing: 0 });
    expect(parts.every(({ ratio }) => ratio === 0)).toBe(true);
  });
});

describe('updatedOnLabel', () => {
  const student = { enrollmentUpdatedAt: '2026-12-16T15:00:00.000Z' } as CampaignFollowUpStudent;

  it('solo pone la fecha si ya actualizó', () => {
    expect(updatedOnLabel({ ...student, enrollmentStatus: 'UPDATED' })).toBe('16/12/2026');
    expect(updatedOnLabel({ ...student, enrollmentStatus: 'ENROLLED' })).toBe('Sin actualizar');
  });
});

describe('parseFollowUpFilters', () => {
  it('ignora lo que no es válido', () => {
    expect(parseFollowUpFilters(new URLSearchParams('state=missing&page=3&pageSize=50'))).toEqual({
      state: 'missing',
      page: 3,
      pageSize: 50,
    });
    expect(parseFollowUpFilters(new URLSearchParams('state=x&page=0'))).toEqual({
      state: '',
      page: 1,
      pageSize: 20,
    });
  });
});
