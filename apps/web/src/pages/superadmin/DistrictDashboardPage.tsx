import {
  CampaignOrigin,
  CampaignStatus,
  type CampaignDetail,
  type DistrictIndicators,
} from '@nexoedu/shared';
import { ChartColumn } from 'lucide-react';
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { IntroAnimation } from '@/components/ui/intro-animation';
import {
  CheckIllustration,
  GraduationIllustration,
  PeopleIllustration,
  SchoolIllustration,
} from '@/components/ui/stat-illustrations';
import { StatTile } from '@/components/ui/stat-tile';
import { useCampaigns } from '@/features/campaigns/api';
import { useCatalogs } from '@/features/catalogs/api';
import { downloadDistrictXlsx, useDistrictIndicators } from '@/features/indicators/api';
import {
  CutoffDate,
  DashboardSkeleton,
  ExportExcelButton,
  PeriodFilter,
  RecalculateButton,
} from '@/features/indicators/components/DashboardParts';
import { FilterSelect } from '@/features/indicators/components/DistrictFilters';
import {
  DistrictCampaignCard,
  LocalitiesCard,
  LocalityOccupationCard,
} from '@/features/indicators/components/DistrictSections';
import { FreshnessCard } from '@/features/indicators/components/FreshnessCard';
import { NeighborhoodsCard } from '@/features/indicators/components/NeighborhoodsCard';
import { SchoolsComparison } from '@/features/indicators/components/SchoolsComparison';
import {
  neighborhoodRows,
  numericSeries,
  parseDistrictFilters,
} from '@/features/indicators/district.rules';
import { countText, parsePeriod, ratioOf, ratioText } from '@/features/indicators/indicators.rules';
import { toastApiError } from '@/lib/api/errors';
import { cn } from '@/lib/utils';

/** Tablero distrital (`/superadmin/dashboard`), la página de inicio del superadmin. */
export function DistrictDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = parseDistrictFilters(searchParams, new Date());
  const period = parsePeriod(searchParams);
  const indicators = useDistrictIndicators(query);
  const catalogs = useCatalogs();
  // El tablero solo trae la campaña elegida, así que las opciones salen de la lista.
  const campaigns = useCampaigns(CampaignOrigin.DISTRICT);
  const data = indicators.data;

  useEffect(() => {
    if (indicators.error) toastApiError(indicators.error);
  }, [indicators.error]);

  function changeFilter(key: 'period' | 'localityId' | 'campaignId', value: string) {
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current);
        if (value) params.set(key, value);
        else params.delete(key);
        return params;
      },
      { replace: true },
    );
  }

  const publishedCampaigns = (campaigns.data ?? []).filter(
    (campaign) => campaign.status !== CampaignStatus.DRAFT,
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Tablero distrital"
        meta={
          <>
            <span>Distrito de Barranquilla</span>
            {data ? <CutoffDate date={data.lastMetricDate} /> : null}
          </>
        }
        actions={
          <>
            <RecalculateButton />
            {data?.lastMetricDate ? (
              <ExportExcelButton download={() => downloadDistrictXlsx(query)} />
            ) : null}
          </>
        }
      />
      {/* Fuera del contenido: los filtros cambian todo lo de abajo y se pueden mover
          aunque no haya datos o falle la consulta. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-brand text-xl font-semibold text-baq-blue-600">Cifras del distrito</h2>
        <div className="flex flex-wrap items-center gap-3">
          <FilterSelect
            label="Localidad"
            all="Todas las localidades"
            value={query.localityId ? String(query.localityId) : ''}
            options={(catalogs.data?.localities ?? []).map(({ id, name }) => ({
              value: String(id),
              label: name,
            }))}
            onChange={(value) => changeFilter('localityId', value)}
          />
          <PeriodFilter value={period} onChange={(next) => changeFilter('period', next)} />
        </div>
      </div>
      {indicators.isPending ? (
        <DashboardSkeleton />
      ) : !data || indicators.isError ? (
        <EmptyState
          title="No pudimos cargar los indicadores"
          description="Revisa los filtros y tu conexión, e intenta de nuevo."
          action={
            <Button variant="outline" size="lg" onClick={() => indicators.refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : !data.lastMetricDate ? (
        <EmptyState
          icon={<ChartColumn />}
          title="Todavía no hay indicadores"
          description="Los números se calculan una vez al día con los datos de las instituciones. No hay ningún corte en este periodo."
        />
      ) : (
        <DistrictContent
          data={data}
          loading={indicators.isPlaceholderData}
          campaigns={publishedCampaigns}
          campaignId={query.campaignId}
          onCampaignChange={(value) => changeFilter('campaignId', value)}
        />
      )}
    </div>
  );
}

/** Tarjetas, desgloses y comparación, cuando ya hay al menos un corte. */
function DistrictContent({
  data,
  loading,
  campaigns,
  campaignId,
  onCampaignChange,
}: {
  data: DistrictIndicators;
  loading: boolean;
  campaigns: CampaignDetail[];
  campaignId: string | undefined;
  onCampaignChange: (campaignId: string) => void;
}) {
  const catalogs = useCatalogs();
  const { studentsTotal, studentsByStatus, freshness, graduates } = data;
  const graduatesRatio = ratioOf(graduates.latest.updated, graduates.latest.eligible);
  const campaign = data.campaignId
    ? data.campaigns.find((item) => item.campaignId === data.campaignId)
    : undefined;
  const localityName = (value: string) =>
    catalogs.data?.localities.find((locality) => String(locality.id) === value)?.name ?? 'Sin dato';
  // Con una localidad elegida la API manda vacíos los desgloses por localidad.
  const allLocalities = data.localityId === null;

  return (
    // Atenuado mientras llegan los filtros nuevos: los números todavía son de los anteriores.
    <IntroAnimation
      aria-busy={loading}
      className={cn('flex flex-col gap-5', loading && 'opacity-60')}
    >
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Instituciones activas"
          value={countText(data.activeSchools)}
          hint="con datos en el último corte"
          tone="blue"
          illustration={SchoolIllustration}
        />
        <StatTile
          label="Estudiantes"
          value={countText(studentsTotal.latest)}
          hint={`${countText(studentsByStatus.latest.ALUMNI)} son egresados`}
          tone="azure"
          illustration={PeopleIllustration}
        />
        <StatTile
          label="Datos actualizados"
          value={ratioText(ratioOf(freshness.latest.GREEN, studentsTotal.latest))}
          hint={`${countText(freshness.latest.GREEN)} de ${countText(studentsTotal.latest)}`}
          tone="green"
          illustration={CheckIllustration}
        />
        <StatTile
          label="Graduados"
          value={ratioText(graduatesRatio)}
          hint={`${countText(graduates.latest.updated)} de ${countText(graduates.latest.eligible)} cumplieron`}
          tone="yellow"
          illustration={GraduationIllustration}
        />
      </dl>
      <div className="grid gap-5 xl:grid-cols-12">
        <FreshnessCard
          latest={freshness.latest}
          total={studentsTotal.latest}
          series={numericSeries(freshness.series)}
          className={allLocalities ? 'xl:col-span-7' : 'xl:col-span-12'}
        />
        {allLocalities ? (
          <LocalitiesCard data={data} localityName={localityName} className="xl:col-span-5" />
        ) : null}
      </div>
      {catalogs.data ? (
        <NeighborhoodsCard
          rows={neighborhoodRows(data, catalogs.data.neighborhoods, catalogs.data.localities)}
          localityId={data.localityId}
        />
      ) : null}
      {allLocalities ? <LocalityOccupationCard data={data} localityName={localityName} /> : null}
      {campaign ? <DistrictCampaignCard campaign={campaign} /> : null}
      <SchoolsComparison
        schools={data.schools}
        campaigns={campaigns}
        campaignId={campaignId}
        onCampaignChange={onCampaignChange}
        withCampaign={data.campaignId !== null}
      />
    </IntroAnimation>
  );
}
