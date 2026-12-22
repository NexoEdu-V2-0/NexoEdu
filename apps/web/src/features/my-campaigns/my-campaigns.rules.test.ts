import type { MyCampaignCard } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import { parseMyCampaignsParams, toMyCampaignsPage } from './my-campaigns.rules';

const cards = Array.from({ length: 25 }, (_, index) => ({ id: `c${index}` }) as MyCampaignCard);

describe('parseMyCampaignsParams', () => {
  it('ignora lo que no es válido', () => {
    expect(parseMyCampaignsParams(new URLSearchParams('page=2&pageSize=50'))).toEqual({
      page: 2,
      pageSize: 50,
    });
    expect(parseMyCampaignsParams(new URLSearchParams('page=x&pageSize=7'))).toEqual({
      page: 1,
      pageSize: 20,
    });
  });
});

describe('toMyCampaignsPage', () => {
  it('deja igual la respuesta ya paginada', () => {
    const page = { items: cards.slice(0, 1), total: 1, page: 1, pageSize: 20 };
    expect(toMyCampaignsPage(page, { page: 1, pageSize: 20 })).toBe(page);
  });

  // TODO(campaign-pagination): borrar junto con `toMyCampaignsPage`.
  it('corta la página pedida si la API manda el arreglo completo', () => {
    const page = toMyCampaignsPage(cards, { page: 2, pageSize: 20 });
    expect(page.total).toBe(25);
    expect(page.items.map(({ id }) => id)).toEqual(['c20', 'c21', 'c22', 'c23', 'c24']);
  });
});
