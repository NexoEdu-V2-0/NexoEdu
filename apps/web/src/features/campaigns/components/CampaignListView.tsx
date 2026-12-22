import {
  CampaignOrigin,
  CampaignStatus,
  MAX_OPEN_CAMPAIGNS_PER_SCHOOL,
  type CampaignDetail,
  type Locality,
} from '@nexoedu/shared';
import { Megaphone, Plus, RotateCcw, Search, SearchX, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { CampaignCard, CampaignCardGrid } from '@/components/ui/campaign-card';
import { Card } from '@/components/ui/card';
import { DataTablePagination } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { ProgressBar } from '@/components/ui/progress-bar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogs } from '@/features/catalogs/api';
import {
  totalPages,
  updateListPage,
  updateListPageSize,
  updateListSearch,
} from '@/features/tenants/tenants.rules';
import { toastApiError } from '@/lib/api/errors';
import { useCampaigns } from '../api';
import {
  CAMPAIGN_STATUS_VIEW,
  campaignDates,
  campaignsPath,
  parseCampaignFilters,
  scopeLabel,
  type CampaignDisplayStatus,
  type CampaignListFilters,
  type CampaignPage,
} from '../campaigns.rules';
import { CampaignOriginBadge, CampaignStatusBadge } from './CampaignBadges';
import { ExtendCampaignDialog } from './ExtendCampaignDialog';
import { GraduatesCard } from './GraduatesCard';

// Esperamos a que la persona deje de escribir antes de buscar.
const SEARCH_DEBOUNCE_MS = 300;

/** Textos que cambian entre el colegio y la Alcaldía. */
const TEXTS = {
  INSTITUTIONAL: {
    title: 'Campañas',
    meta: 'Las que publica tu colegio. Las distritales de la Secretaría llegan a tus estudiantes sin pasar por aquí.',
    list: 'Campañas del colegio',
    create: 'Nueva campaña',
  },
  DISTRICT: {
    title: 'Campañas distritales',
    meta: 'Las publica la Secretaría de Educación y llegan a los estudiantes elegibles de los colegios del alcance.',
    list: 'Campañas de la Alcaldía',
    create: 'Nueva campaña distrital',
  },
} as const;

/** Lista de campañas del admin o del superadmin. Los filtros viven en la URL. */
export function CampaignListView({ origin }: { origin: CampaignOrigin }) {
  const texts = TEXTS[origin];
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = parseCampaignFilters(searchParams);
  const campaigns = useCampaigns(origin, filters);
  const { openCount, systemCampaign } = campaigns.data ?? {};

  useEffect(() => {
    if (campaigns.error) toastApiError(campaigns.error);
  }, [campaigns.error]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={texts.title}
        meta={<span>{texts.meta}</span>}
        actions={
          <Link to={`${campaignsPath(origin)}/new`} className={buttonVariants({ size: 'lg' })}>
            <Plus aria-hidden="true" />
            {texts.create}
          </Link>
        }
      />
      {campaigns.isPending ? (
        <CampaignCardGrid aria-label="Cargando campañas">
          {[1, 2, 3].map((item) => (
            <li key={item}>
              <Skeleton className="h-96 w-full" />
            </li>
          ))}
        </CampaignCardGrid>
      ) : campaigns.isError ? (
        <EmptyState
          title="No pudimos cargar las campañas"
          description="Revisa tu conexión e intenta de nuevo."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" size="lg" onClick={() => campaigns.refetch()}>
                Reintentar
              </Button>
              {filters.search || filters.status ? (
                <Button variant="outline" size="lg" onClick={() => setSearchParams({})}>
                  Limpiar filtros
                </Button>
              ) : null}
            </div>
          }
        />
      ) : (
        <>
          {/* TODO(campaign-pagination): el colegio siempre trae `openCount` cuando el back lo mande. */}
          {openCount !== undefined ? <OpenCampaigns count={openCount} /> : null}
          {systemCampaign ? <GraduatesCard campaign={systemCampaign} /> : null}
          <CampaignGrid
            title={texts.list}
            origin={origin}
            filters={filters}
            campaigns={campaigns.data}
          />
        </>
      )}
    </div>
  );
}

/** Cuánto del tope de campañas abiertas lleva el colegio. */
function OpenCampaigns({ count }: { count: number }) {
  return (
    <Card className="gap-2 p-5 text-[15px]">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-brand text-lg font-semibold text-baq-blue-600">Campañas abiertas</h2>
        <strong>
          {count} de {MAX_OPEN_CAMPAIGNS_PER_SCHOOL}
        </strong>
      </div>
      <ProgressBar
        value={(count / MAX_OPEN_CAMPAIGNS_PER_SCHOOL) * 100}
        label="Campañas abiertas del tope"
      />
      <p className="text-[13px] text-text-muted">
        Cuentan los borradores, las programadas y las activas. Graduados y las distritales no
        cuentan.
      </p>
    </Card>
  );
}

/** Buscador, filtro por estado, tarjetas y paginador. */
function CampaignGrid({
  title,
  origin,
  filters,
  campaigns,
}: {
  title: string;
  origin: CampaignOrigin;
  filters: CampaignListFilters;
  campaigns: CampaignPage;
}) {
  const [, setSearchParams] = useSearchParams();
  const [searchText, setSearchText] = useState(filters.search);
  const [extending, setExtending] = useState<CampaignDetail | null>(null);
  const catalogs = useCatalogs();
  const hasFilters = Boolean(filters.search || filters.status);

  const urlSearch = filters.search;
  useEffect(() => {
    const text = searchText.trim();
    if (text === urlSearch) return;
    const timer = setTimeout(() => {
      setSearchParams((current) => updateListSearch(current, { search: text }), { replace: true });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchText, urlSearch, setSearchParams]);

  return (
    <section aria-labelledby="campaigns-title" className="flex flex-col gap-4 text-[15px]">
      <h2 id="campaigns-title" className="font-brand text-xl font-semibold text-baq-blue-600">
        {title}
      </h2>
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-[2_1_260px]">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Buscar por título"
            placeholder="Buscar por título"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            className="pl-10"
          />
        </div>
        <Select
          value={filters.status}
          onValueChange={(value) =>
            setSearchParams((current) => updateListSearch(current, { status: value ?? '' }))
          }
        >
          <SelectTrigger aria-label="Estado" className="flex-[1_1_180px]">
            <SelectValue>
              {filters.status ? CAMPAIGN_STATUS_VIEW[filters.status].label : 'Todos los estados'}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">Todos los estados</SelectItem>
            {(Object.keys(CAMPAIGN_STATUS_VIEW) as CampaignDisplayStatus[]).map((status) => (
              <SelectItem key={status} value={status}>
                {CAMPAIGN_STATUS_VIEW[status].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {campaigns.total === 0 ? (
        <EmptyState
          icon={hasFilters ? <SearchX /> : <Megaphone />}
          title={hasFilters ? 'No hay campañas con esos filtros' : 'Aún no hay campañas'}
          description={
            hasFilters
              ? 'Prueba con otro título u otro estado.'
              : 'Las campañas les piden a los estudiantes que actualicen sus datos.'
          }
          action={
            hasFilters ? (
              <Button
                variant="outline"
                size="lg"
                onClick={() => {
                  setSearchText('');
                  setSearchParams({});
                }}
              >
                Limpiar filtros
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <CampaignCardGrid>
            {campaigns.items.map((campaign) => (
              <li key={campaign.id} className="min-w-0">
                <CampaignItem
                  campaign={campaign}
                  origin={origin}
                  localities={catalogs.data?.localities}
                  onExtend={() => setExtending(campaign)}
                />
              </li>
            ))}
          </CampaignCardGrid>
          <DataTablePagination
            page={filters.page}
            totalPages={totalPages(campaigns.total, filters.pageSize)}
            total={campaigns.total}
            pageSize={filters.pageSize}
            onPageChange={(page) => setSearchParams((current) => updateListPage(current, page))}
            onPageSizeChange={(pageSize) =>
              setSearchParams((current) => updateListPageSize(current, pageSize))
            }
          />
        </>
      )}

      {extending ? (
        <ExtendCampaignDialog
          campaign={extending}
          open
          onOpenChange={(open) => {
            if (!open) setExtending(null);
          }}
        />
      ) : null}
    </section>
  );
}

function CampaignItem({
  campaign,
  origin,
  localities,
  onExtend,
}: {
  campaign: CampaignDetail;
  origin: CampaignOrigin;
  localities: Locality[] | undefined;
  onExtend: () => void;
}) {
  return (
    <CampaignCard
      title={campaign.title}
      description={campaign.description}
      imageUrl={campaign.imageUrl}
      dates={campaignDates(campaign.startsAt, campaign.endsAt)}
      badges={
        <>
          <CampaignOriginBadge origin={origin} />
          <CampaignStatusBadge campaign={campaign} />
          {campaign.origin === CampaignOrigin.DISTRICT ? (
            <Badge variant="outline" className="shrink whitespace-normal">
              {scopeLabel(campaign, localities)}
            </Badge>
          ) : null}
        </>
      }
    >
      <div className="flex flex-wrap gap-x-4">
        <Link
          to={`${campaignsPath(origin)}/${campaign.id}`}
          aria-label={`Ver seguimiento de ${campaign.title}`}
          className={buttonVariants({ variant: 'text', size: 'inline', className: 'h-11' })}
        >
          <Users aria-hidden="true" />
          Ver seguimiento
        </Link>
        {campaign.status === CampaignStatus.CLOSED ? (
          <Button
            variant="text"
            size="inline"
            className="h-11"
            aria-label={`Reabrir o extender ${campaign.title}`}
            onClick={onExtend}
          >
            <RotateCcw aria-hidden="true" />
            Reabrir o extender
          </Button>
        ) : null}
      </div>
    </CampaignCard>
  );
}
