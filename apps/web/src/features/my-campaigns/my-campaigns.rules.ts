import type { MyCampaignCard, PageQuery, PageResult } from '@nexoedu/shared';
import { parsePageSize } from '@/components/ui/data-table.rules';

/** Página que pide el estudiante, tal como vive en la URL. */
export type MyCampaignsParams = Pick<PageQuery, 'page' | 'pageSize'>;

/** Lee la página de la URL; lo que no sea válido se ignora. */
export function parseMyCampaignsParams(search: URLSearchParams): MyCampaignsParams {
  const page = Number(search.get('page'));
  return { page: Number.isInteger(page) && page > 0 ? page : 1, pageSize: parsePageSize(search) };
}

/**
 * La API de hoy manda todas las campañas en un arreglo; si llega así, se corta
 * aquí la página pedida.
 *
 * TODO(campaign-pagination): borrar cuando `GET /me/campaigns` devuelva `PageResult`.
 */
export function toMyCampaignsPage(
  response: MyCampaignCard[] | PageResult<MyCampaignCard>,
  { page, pageSize }: MyCampaignsParams,
): PageResult<MyCampaignCard> {
  if (!Array.isArray(response)) return response;
  const start = (page - 1) * pageSize;
  return {
    items: response.slice(start, start + pageSize),
    total: response.length,
    page,
    pageSize,
  };
}
