import {
  CampaignCategory,
  CampaignOrigin,
  CampaignScope,
  CampaignStatus,
  type CampaignDetail,
  type CampaignFieldToUpdate,
  type EligibilityCriteria,
  type Locality,
} from '@nexoedu/shared';
import { formatBogotaDate } from '@/lib/dates';

/** Campañas por página: dos filas de dos, como el diseño. */
export const CAMPAIGNS_PAGE_SIZE = 4;

/**
 * Estado que ve la persona. "Programada" no existe en la base: es una campaña
 * ACTIVE cuya fecha de inicio todavía no llega.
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

/** Nombre de cada tipo de campaña, en el orden en que se ofrecen. */
export const CAMPAIGN_CATEGORY_LABELS: Record<CampaignCategory, string> = {
  DATA_UPDATE: 'Actualización de datos',
  HEALTH: 'Salud',
  EDUCATION: 'Becas y educación',
  EMPLOYMENT: 'Empleo',
  CULTURE_SPORTS: 'Cultura y deporte',
  OTHER: 'Otro',
};

/** El tipo que venga en la URL, o `''` si no es uno de la lista. */
export function parseCampaignCategory(params: URLSearchParams): CampaignCategory | '' {
  const category = params.get('category') ?? '';
  return category in CAMPAIGN_CATEGORY_LABELS ? (category as CampaignCategory) : '';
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

/**
 * Cuenta las campañas que gastan cupo del tope del colegio: borradores,
 * programadas y activas. Graduados no cuenta. La API ya entrega como CLOSED las
 * que pasaron su cierre.
 */
export function countOpenCampaigns(campaigns: CampaignDetail[]): number {
  return campaigns.filter(
    (campaign) => !campaign.isSystemCampaign && campaign.status !== CampaignStatus.CLOSED,
  ).length;
}

/** Filtros de la lista, que viven en la URL. */
export interface CampaignListFilters {
  search: string;
  status: CampaignDisplayStatus | '';
  category: CampaignCategory | '';
  page: number;
}

/** Lee los filtros de la URL; lo que no sea válido se ignora. */
export function parseCampaignFilters(params: URLSearchParams): CampaignListFilters {
  const page = Number(params.get('page'));
  const status = params.get('status') ?? '';
  return {
    search: params.get('search')?.trim() ?? '',
    status: status in CAMPAIGN_STATUS_VIEW ? (status as CampaignDisplayStatus) : '',
    category: parseCampaignCategory(params),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** Filtra por título, estado y tipo. Graduados va aparte, fija arriba. */
export function filterCampaigns(
  campaigns: CampaignDetail[],
  {
    search,
    status,
    category,
  }: Pick<CampaignListFilters, 'search' | 'status'> & {
    category?: CampaignListFilters['category'];
  },
  now: Date,
): CampaignDetail[] {
  const text = search.toLowerCase();
  return campaigns.filter(
    (campaign) =>
      !campaign.isSystemCampaign &&
      campaign.title.toLowerCase().includes(text) &&
      (!status || campaignDisplayStatus(campaign, now) === status) &&
      (!category || campaign.category === category),
  );
}

/** Carpeta de rutas de campañas según el origen. */
export function campaignsPath(origin: CampaignOrigin): string {
  return origin === CampaignOrigin.DISTRICT ? '/superadmin/campaigns' : '/admin/campaigns';
}

/** Ruta de la API del CRUD según el origen. */
export function campaignsEndpoint(origin: CampaignOrigin): string {
  return origin === CampaignOrigin.DISTRICT ? '/district-campaigns' : '/campaigns';
}

/** Un dato que se marca en el formulario; la ocupación son cinco campos de la API. */
export const FIELD_GROUPS: { label: string; short: string; fields: CampaignFieldToUpdate[] }[] = [
  { label: 'Correo electrónico', short: 'Correo', fields: ['email'] },
  { label: 'Teléfono', short: 'Teléfono', fields: ['phone'] },
  { label: 'Dirección', short: 'Dirección', fields: ['address'] },
  { label: 'Localidad', short: 'Localidad', fields: ['localityId'] },
  { label: 'Barrio', short: 'Barrio', fields: ['neighborhoodId'] },
  {
    label: 'Situación ocupacional',
    short: 'Ocupación',
    fields: ['occupationStatus', 'studyPlace', 'studySince', 'workPlace', 'workSince'],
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
  // Los campos viejos de ocupación ya no se mandan; si quedaran, la API volvería a pedirla.
  next.delete('occupationPlace');
  next.delete('occupationSince');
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
  if (campaign.scope === CampaignScope.ALL) return 'Todas las instituciones';
  if (campaign.scope === CampaignScope.TENANTS) {
    const count = campaign.scopeTenantIds.length;
    return count === 1 ? '1 institución' : `${count} instituciones`;
  }
  const names = campaign.scopeLocalityIds.map(
    (id) => localities?.find((locality) => locality.id === id)?.name ?? `Localidad ${id}`,
  );
  return new Intl.ListFormat('es').format(names);
}
