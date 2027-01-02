import { CampaignOrigin, type SchoolDistrictCampaign } from '@nexoedu/shared';
import { CalendarDays, Megaphone } from 'lucide-react';
import { useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton } from '@/components/ui/skeleton';
import { useSchoolDistrictCampaign, useSchoolDistrictFollowUp } from '@/features/campaigns/api';
import { campaignDates, formatCount } from '@/features/campaigns/campaigns.rules';
import {
  CampaignCategoryBadge,
  CampaignOriginBadge,
  CampaignStatusBadge,
} from '@/features/campaigns/components/CampaignBadges';
import { FollowUpStats } from '@/features/campaigns/components/FollowUpSection';
import { FollowUpStudents } from '@/features/campaigns/components/FollowUpStudents';
import { StageTimeline } from '@/features/campaigns/components/StageTimeline';
import { ProgressDonut } from '@/features/campaigns/components/ProgressDonut';
import {
  parseFollowUpFilters,
  progressParts,
  type FollowUpFilters,
} from '@/features/campaigns/follow-up.rules';
import { useCatalogs } from '@/features/catalogs/api';
import { updateListPageSize, updateListSearch } from '@/features/tenants/tenants.rules';
import { useBreadcrumbEntity } from '@/layouts/AppLayout';
import { isMissingRecord, toastApiError } from '@/lib/api/errors';

const BACK = { to: '/admin/campaigns?tab=distritales', label: 'Campañas' };

/** Distrital vista por el colegio, solo lectura (`/admin/campaigns/district/:id`). */
export function SchoolDistrictCampaignPage() {
  const { id = '' } = useParams();
  const campaign = useSchoolDistrictCampaign(id);
  useBreadcrumbEntity(campaign.data?.title);

  // Si no existe basta con la pantalla: el toast repetiría lo mismo.
  const missing = isMissingRecord(campaign.error);
  useEffect(() => {
    if (campaign.error && !missing) toastApiError(campaign.error);
  }, [campaign.error, missing]);

  if (campaign.isPending) {
    return (
      <div className="flex flex-col gap-5" aria-label="Cargando campaña">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (campaign.isError) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader title="Campaña distrital" back={BACK} />
        <EmptyState
          icon={<Megaphone />}
          title={missing ? 'No encontramos esta campaña' : 'No pudimos cargar la campaña'}
          description={
            missing ? 'Puede que el enlace esté mal.' : 'Revisa tu conexión e intenta de nuevo.'
          }
          action={
            missing ? undefined : (
              <Button variant="outline" size="lg" onClick={() => campaign.refetch()}>
                Reintentar
              </Button>
            )
          }
        />
      </div>
    );
  }

  return <DistrictContent key={id} campaign={campaign.data} />;
}

function DistrictContent({ campaign }: { campaign: SchoolDistrictCampaign }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = parseFollowUpFilters(searchParams);
  const followUp = useSchoolDistrictFollowUp(campaign.id, filters);
  const catalogs = useCatalogs();
  const data = followUp.data;

  useEffect(() => {
    if (followUp.error) toastApiError(followUp.error);
  }, [followUp.error]);

  function changeFilters({ state, page, pageSize }: FollowUpFilters) {
    setSearchParams((current) => {
      const next = updateListPageSize(updateListSearch(current, { state }), pageSize);
      if (page > 1) next.set('page', String(page));
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={campaign.title}
        back={BACK}
        meta={
          <>
            <CampaignOriginBadge origin={CampaignOrigin.DISTRICT} />
            <CampaignStatusBadge campaign={campaign} />
            <CampaignCategoryBadge category={campaign.category} />
            <span className="inline-flex items-center gap-1.5 text-sm">
              <CalendarDays className="size-4" aria-hidden="true" />
              {campaignDates(campaign.startsAt, campaign.endsAt)}
            </span>
          </>
        }
      />

      <SectionCard
        title="Sobre la campaña"
        description="La publicó la Alcaldía; es solo de consulta."
      >
        {campaign.imageUrl ? (
          <img
            src={campaign.imageUrl}
            alt={`Imagen de la campaña ${campaign.title}`}
            className="max-h-72 w-fit max-w-full rounded-lg object-contain"
          />
        ) : null}
        <p className="leading-normal wrap-anywhere whitespace-pre-line text-text-secondary">
          {campaign.description}
        </p>
      </SectionCard>

      {campaign.stages.length > 0 ? (
        <SectionCard
          title="En qué va"
          description="La Alcaldía maneja las etapas de esta campaña; aquí solo las consultas."
        >
          <StageTimeline stages={campaign.stages} />
        </SectionCard>
      ) : null}

      {followUp.isError ? (
        <EmptyState
          title="No pudimos cargar tus estudiantes"
          description="Revisa tu conexión e intenta de nuevo."
          action={
            <Button variant="outline" size="lg" onClick={() => followUp.refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : (
        <>
          <FollowUpStats data={data} />
          {data ? (
            <SectionCard
              title="Avance"
              description={`${formatCount(data.updated)} de ${formatCount(data.eligible)} de tus estudiantes actualizaron sus datos`}
            >
              <ProgressDonut parts={progressParts(data)} />
            </SectionCard>
          ) : null}
          <FollowUpStudents
            schoolView
            origin={CampaignOrigin.DISTRICT}
            campaignId={campaign.id}
            students={data?.students}
            grades={catalogs.data?.grades}
            filters={filters}
            onChange={changeFilters}
          />
        </>
      )}
    </div>
  );
}
