import type { CampaignDetail, CampaignFollowUp, CatalogsResponse } from '@nexoedu/shared';
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionCard } from '@/components/ui/section-card';
import {
  CheckIllustration,
  ClockIllustration,
  FormIllustration,
  PeopleIllustration,
} from '@/components/ui/stat-illustrations';
import { StatTile } from '@/components/ui/stat-tile';
import { updateListPageSize, updateListSearch } from '@/features/tenants/tenants.rules';
import { toastApiError } from '@/lib/api/errors';
import { useCampaignFollowUp } from '../api';
import { formatCount } from '../campaigns.rules';
import { parseFollowUpFilters, progressParts, type FollowUpFilters } from '../follow-up.rules';
import { CampaignScopeCard } from './CampaignScopeCard';
import { FollowUpStudents } from './FollowUpStudents';
import { ProgressDonut } from './ProgressDonut';

/** Seguimiento de una campaña: cifras, avance, alcance y estudiantes. */
export function FollowUpSection({
  campaign,
  catalogs,
}: {
  campaign: CampaignDetail;
  catalogs: CatalogsResponse | undefined;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = parseFollowUpFilters(searchParams);
  const followUp = useCampaignFollowUp(campaign.origin, campaign.id, filters);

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

  if (followUp.isError) {
    return (
      <>
        <CampaignScopeCard campaign={campaign} catalogs={catalogs} />
        <EmptyState
          title="No pudimos cargar el seguimiento"
          description="Revisa tu conexión e intenta de nuevo."
          action={
            <Button variant="outline" size="lg" onClick={() => followUp.refetch()}>
              Reintentar
            </Button>
          }
        />
      </>
    );
  }

  const data = followUp.data;
  return (
    <>
      <FollowUpStats data={data} />
      {data ? (
        <SectionCard
          title="Avance"
          description={`${formatCount(data.updated)} de ${formatCount(data.eligible)} actualizaron sus datos`}
        >
          <ProgressDonut parts={progressParts(data)} />
        </SectionCard>
      ) : null}
      <CampaignScopeCard campaign={campaign} catalogs={catalogs} eligible={data?.eligible} />
      <FollowUpStudents
        origin={campaign.origin}
        campaignId={campaign.id}
        students={data?.students}
        grades={catalogs?.grades}
        filters={filters}
        onChange={changeFilters}
      />
    </>
  );
}

/** Las cuatro cifras. Cada una coincide con el total de su filtro en la tabla. */
export function FollowUpStats({ data }: { data: CampaignFollowUp | undefined }) {
  const value = (count: number | undefined) =>
    count === undefined ? undefined : formatCount(count);
  return (
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatTile
        label="Elegibles"
        value={value(data?.eligible)}
        hint="Quienes la ven"
        tone="blue"
        illustration={PeopleIllustration}
      />
      <StatTile
        label="Inscritos"
        value={value(data?.enrolled)}
        hint="Aún sin actualizar"
        tone="yellow"
        illustration={FormIllustration}
      />
      <StatTile
        label="Actualizaron"
        value={value(data?.updated)}
        tone="green"
        illustration={CheckIllustration}
      />
      <StatTile
        label="Faltan"
        value={value(data?.missing)}
        hint="Inscritos o no"
        tone="red"
        illustration={ClockIllustration}
      />
    </dl>
  );
}
