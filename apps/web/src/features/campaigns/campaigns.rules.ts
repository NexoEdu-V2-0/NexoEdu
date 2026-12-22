import {
  CampaignOrigin,
  CampaignScope,
  CampaignStatus,
  type CampaignDetail,
  type CampaignFieldToUpdate,
  type EligibilityCriteria,
  type Locality,
  type PageResult,
} from '@nexoedu/shared';
import { parsePageSize } from '@/components/ui/data-table.rules';
import { formatBogotaDate } from '@/lib/dates';

/**
 * Estado que ve la persona. "Programada" no existe en la base: es una campaña
 * ACTIVE cuya fecha de inicio todavía no llega.
 *
 * TODO(campaign-pagination): usar el tipo de `@nexoedu/shared` cuando el back acepte `status`.
 */
export type CampaignDisplayStatus = 'DRAFT' | 'UPCOMING' | 'ACTIVE' | 'CLOSED';

/** Texto y color de cada estado. */
export const CAMPAIGN_STATUS_VIEW = {
  DRAFT: { label: 'Borrador', badge: 'outline' },
  UPCOMING: { label: 'Programada', badge: 'yellow' },
  ACTIVE: { label: 'Activa', badge: 'green' },
  CLOSED: { label: 'Cerrada', badge: 'gray' },
} as const satisfies Record<CampaignDisplayStatus, { label: string; badge: string }>;

/** Texto del chip de origen. */
export const CAMPAIGN_ORIGIN_LABELS: Record<CampaignOrigin, string> = {
  DISTRICT: 'Distrital · Alcaldía',
  INSTITUTIONAL: 'Institucional',
};

const bogotaDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Día de Bogotá (`YYYY-MM-DD`) de un instante, el formato de los `input` de fecha. */
export function toBogotaDay(date: Date | string): string {
  return bogotaDay.format(new Date(date));
}

/** Último segundo del día en Bogotá, para que la campaña esté abierta todo ese día. */
export function endOfBogotaDay(day: string): string {
  return new Date(`${day}T23:59:59-05:00`).toISOString();
}

/**
 * Traduce el estado de la base al que se muestra.
 *
 * @param campaign Estado y fecha de inicio.
 * @param now Instante que se toma como "ahora".
 */
export function campaignDisplayStatus(
  campaign: Pick<CampaignDetail, 'status' | 'startsAt'>,
  now: Date,
): CampaignDisplayStatus {
  if (campaign.status !== CampaignStatus.ACTIVE) return campaign.status;
  return new Date(campaign.startsAt) > now ? 'UPCOMING' : 'ACTIVE';
}

/** Rango de fechas de la tarjeta. Solo Graduados no tiene cierre. */
export function campaignDates(startsAt: string, endsAt: string | null): string {
  if (!endsAt) return 'Sin fecha de cierre';
  return `${formatBogotaDate(startsAt)} – ${formatBogotaDate(endsAt)}`;
}

/** Filtros de la lista, que viven en la URL. */
export interface CampaignListFilters {
  search: string;
  status: CampaignDisplayStatus | '';
  page: number;
  pageSize: number;
}

/** Lee los filtros de la URL; lo que no sea válido se ignora. */
export function parseCampaignFilters(params: URLSearchParams): CampaignListFilters {
  const page = Number(params.get('page'));
  const status = params.get('status') ?? '';
  return {
    search: params.get('search')?.trim() ?? '',
    status: status in CAMPAIGN_STATUS_VIEW ? (status as CampaignDisplayStatus) : '',
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: parsePageSize(params),
  };
}

/** Query string de la lista de campañas, solo con los filtros que tienen valor. */
export function toCampaignListQuery({
  page,
  pageSize,
  search,
  status,
}: CampaignListFilters): string {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (search) query.set('search', search);
  if (status) query.set('status', status);
  return query.toString();
}

/**
 * Página de campañas con lo que la pantalla muestra aparte de la lista.
 *
 * TODO(campaign-pagination): usar el tipo de `@nexoedu/shared` cuando exista
 * (petición al back en `docs/context/DEBT.md`).
 */
export interface CampaignPage extends PageResult<CampaignDetail> {
  /** Campañas que gastan cupo del tope del colegio. La API de hoy no lo manda. */
  openCount?: number;
  /** Graduados, que no se pagina con las demás. */
  systemCampaign?: CampaignDetail | null;
}

/**
 * Separa a Graduados de la lista, porque la API de hoy la manda entre las demás.
 *
 * TODO(campaign-pagination): borrar cuando el back mande `systemCampaign`.
 */
export function toCampaignPage(page: CampaignPage): CampaignPage {
  const inList = page.items.find((campaign) => campaign.isSystemCampaign);
  if (!inList) return page;
  return {
    ...page,
    items: page.items.filter((campaign) => campaign !== inList),
    total: page.total - 1,
    systemCampaign: inList,
  };
}

/** Carpeta de rutas de campañas según el origen. */
export function campaignsPath(origin: CampaignOrigin): string {
  return origin === CampaignOrigin.DISTRICT ? '/superadmin/campaigns' : '/admin/campaigns';
}

/** Ruta de la API del CRUD según el origen. */
export function campaignsEndpoint(origin: CampaignOrigin): string {
  return origin === CampaignOrigin.DISTRICT ? '/district-campaigns' : '/campaigns';
}

/** Un dato que se marca en el formulario; la ocupación son tres campos de la API. */
export const FIELD_GROUPS: { label: string; short: string; fields: CampaignFieldToUpdate[] }[] = [
  { label: 'Correo electrónico', short: 'Correo', fields: ['email'] },
  { label: 'Teléfono', short: 'Teléfono', fields: ['phone'] },
  { label: 'Dirección', short: 'Dirección', fields: ['address'] },
  { label: 'Localidad', short: 'Localidad', fields: ['localityId'] },
  { label: 'Barrio', short: 'Barrio', fields: ['neighborhoodId'] },
  {
    label: 'Situación ocupacional',
    short: 'Ocupación',
    fields: ['occupationStatus', 'occupationPlace', 'occupationSince'],
  },
];

/**
 * Marca o desmarca un dato. Localidad y barrio se mueven juntos en un sentido:
 * si el estudiante cambia de localidad sin poder cambiar el barrio, la API lo
 * rechaza porque el barrio viejo no es de la localidad nueva.
 */
export function toggleFieldGroup(
  current: CampaignFieldToUpdate[],
  fields: CampaignFieldToUpdate[],
  checked: boolean,
): CampaignFieldToUpdate[] {
  const next = new Set(current);
  for (const field of fields) {
    if (checked) next.add(field);
    else next.delete(field);
  }
  if (checked && fields.includes('localityId')) next.add('neighborhoodId');
  if (!checked && fields.includes('neighborhoodId')) next.delete('localityId');
  return [...next];
}

/** "14 a 18 años", "Desde 14 años", "Hasta 18 años" o "Todas". */
export function ageRangeLabel({ minAge, maxAge }: EligibilityCriteria): string {
  if (minAge !== undefined && maxAge !== undefined) return `${minAge} a ${maxAge} años`;
  if (minAge !== undefined) return `Desde ${minAge} años`;
  if (maxAge !== undefined) return `Hasta ${maxAge} años`;
  return 'Todas';
}

/** Número con separador de miles: 5240 → "5.240". */
export function formatCount(value: number): string {
  return new Intl.NumberFormat('es-CO').format(value);
}

/** Resumen del alcance de una distrital: "Riomar y Suroriente", "3 colegios"… */
export function scopeLabel(
  campaign: Extract<CampaignDetail, { origin: 'DISTRICT' }>,
  localities: Locality[] | undefined,
): string {
  if (campaign.scope === CampaignScope.ALL) return 'Todos los colegios';
  if (campaign.scope === CampaignScope.TENANTS) {
    const count = campaign.scopeTenantIds.length;
    return count === 1 ? '1 colegio' : `${count} colegios`;
  }
  const names = campaign.scopeLocalityIds.map(
    (id) => localities?.find((locality) => locality.id === id)?.name ?? `Localidad ${id}`,
  );
  return new Intl.ListFormat('es').format(names);
}
