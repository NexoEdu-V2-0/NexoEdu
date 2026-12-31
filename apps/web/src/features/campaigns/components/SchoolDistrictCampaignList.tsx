import { CampaignOrigin, type SchoolDistrictCampaign } from '@nexoedu/shared';
import { Megaphone, Users } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button, buttonVariants } from '@/components/ui/button';
import { CampaignCard, CampaignCardGrid } from '@/components/ui/campaign-card';
import { DataTablePagination } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Skeleton } from '@/components/ui/skeleton';
import { totalPages } from '@/features/tenants/tenants.rules';
import { toastApiError } from '@/lib/api/errors';
import { useSchoolDistrictCampaigns } from '../api';
import { campaignDates, CAMPAIGNS_PAGE_SIZE, parseCampaignCategory } from '../campaigns.rules';
import { schoolParticipationLabel } from '../school-district.rules';
import { CampaignCategoryBadge, CampaignOriginBadge, CampaignStatusBadge } from './CampaignBadges';
import { CategoryFilter } from './CategoryFilter';

/** Tarjetas de las distritales que alcanzan al colegio, con el avance de sus estudiantes. */
export function SchoolDistrictCampaignList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = Number(searchParams.get('page'));
  const page = Number.isInteger(requested) && requested > 0 ? requested : 1;
  const category = parseCampaignCategory(searchParams);
  const campaigns = useSchoolDistrictCampaigns(page, category);

  // La pestaña y el tipo viven en la URL; al cambiar de tipo se vuelve a la primera página.
  function show(nextCategory: string, nextPage: number) {
    setSearchParams({
      tab: 'distritales',
      ...(nextCategory ? { category: nextCategory } : {}),
      ...(nextPage > 1 ? { page: String(nextPage) } : {}),
    });
  }
  const filter = (
    <CategoryFilter
      value={category}
      onChange={(next) => show(next, 1)}
      className="w-full sm:w-64"
    />
  );

  useEffect(() => {
    if (campaigns.error) toastApiError(campaigns.error);
  }, [campaigns.error]);

  if (campaigns.isPending) {
    return (
      <CampaignCardGrid aria-label="Cargando campañas distritales">
        {[1, 2, 3].map((item) => (
          <li key={item}>
            <Skeleton className="h-96 w-full" />
          </li>
        ))}
      </CampaignCardGrid>
    );
  }

  if (campaigns.isError) {
    return (
      <EmptyState
        title="No pudimos cargar las campañas"
        description="Revisa tu conexión e intenta de nuevo."
        action={
          <Button variant="outline" size="lg" onClick={() => campaigns.refetch()}>
            Reintentar
          </Button>
        }
      />
    );
  }

  const { items, total } = campaigns.data;
  if (total === 0 && category) {
    return (
      <div className="flex flex-col gap-4">
        {filter}
        <EmptyState
          icon={<Megaphone />}
          title="No hay campañas de ese tipo"
          description="Prueba con otro tipo."
        />
      </div>
    );
  }
  if (total === 0) {
    return (
      <EmptyState
        icon={<Megaphone />}
        title="Aún no hay campañas distritales"
        description="Cuando la Alcaldía publique una que incluya a tu institución, saldrá aquí."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4 text-[15px]">
      {filter}
      <CampaignCardGrid aria-label="Campañas distritales">
        {items.map((campaign) => (
          <li key={campaign.id} className="min-w-0">
            <DistrictItem campaign={campaign} />
          </li>
        ))}
      </CampaignCardGrid>
      <DataTablePagination
        page={page}
        totalPages={totalPages(total, CAMPAIGNS_PAGE_SIZE)}
        pageSize={CAMPAIGNS_PAGE_SIZE}
        total={total}
        onPageChange={(next) => show(category, next)}
      />
    </div>
  );
}

function DistrictItem({ campaign }: { campaign: SchoolDistrictCampaign }) {
  const { eligible, updated } = campaign;
  return (
    <CampaignCard
      title={campaign.title}
      description={campaign.description}
      imageUrl={campaign.imageUrl}
      dates={campaignDates(campaign.startsAt, campaign.endsAt)}
      badges={
        <>
          <CampaignOriginBadge origin={CampaignOrigin.DISTRICT} />
          <CampaignStatusBadge campaign={campaign} />
          <CampaignCategoryBadge category={campaign.category} />
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold">{schoolParticipationLabel(updated, eligible)}</p>
        {eligible > 0 ? (
          <ProgressBar value={(updated / eligible) * 100} label={`Avance de ${campaign.title}`} />
        ) : null}
        <Link
          to={`/admin/campaigns/district/${campaign.id}`}
          aria-label={`Ver estudiantes de ${campaign.title}`}
          className={buttonVariants({ variant: 'text', size: 'inline', className: 'h-11 w-fit' })}
        >
          <Users aria-hidden="true" />
          Ver estudiantes
        </Link>
      </div>
    </CampaignCard>
  );
}
