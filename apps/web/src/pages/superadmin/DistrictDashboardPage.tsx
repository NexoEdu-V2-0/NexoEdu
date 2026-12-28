import { CampaignOrigin, CampaignStatus, type DistrictIndicators } from '@nexoedu/shared';
import { Award, ChartColumn, GraduationCap, RefreshCw, School } from 'lucide-react';
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ProgressBar } from '@/components/ui/progress-bar';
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
import { DistrictFilters } from '@/features/indicators/components/DistrictFilters';
import {
  DistrictCampaignCard,
  LocalitiesCard,
  LocalityOccupationCard,
} from '@/features/indicators/components/DistrictSections';
import { FreshnessBar } from '@/features/indicators/components/FreshnessBar';
import { NeighborhoodsCard } from '@/features/indicators/components/NeighborhoodsCard';
import { SchoolsComparison } from '@/features/indicators/components/SchoolsComparison';
import { StatCard } from '@/features/indicators/components/StatCard';
import { neighborhoodRows, parseDistrictFilters } from '@/features/indicators/district.rules';
import { countText, parsePeriod, ratioOf, ratioText } from '@/features/indicators/indicators.rules';
import { toastApiError } from '@/lib/api/errors';
import { cn } from '@/lib/utils';

/** Tablero distrital (`/superadmin/dashboard`), la página de inicio del superadmin. */
export function DistrictDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = parseDistrictFilters(searchParams, new Date());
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

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Tablero distrital"
        meta={
          <div className="flex w-full flex-col gap-2">
            <span>Distrito de Barranquilla</span>
            {data ? <CutoffDate date={data.lastMetricDate} /> : null}
          </div>
        }
        actions={
          <>
            <PeriodFilter
              value={parsePeriod(searchParams)}
              onChange={(period) => changeFilter('period', period)}
            />
            <DistrictFilters
              localities={catalogs.data?.localities ?? []}
              campaigns={(campaigns.data ?? []).filter(
                (campaign) => campaign.status !== CampaignStatus.DRAFT,
              )}
              localityId={query.localityId}
              campaignId={query.campaignId}
              onChange={changeFilter}
            />
            {data?.lastMetricDate ? (
              <ExportExcelButton download={() => downloadDistrictXlsx(query)} />
            ) : null}
            <RecalculateButton />
          </>
        }
      />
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
          description="Los números se calculan una vez al día con los datos de los colegios. No hay ningún corte en este periodo."
        />
      ) : (
        <DistrictContent data={data} loading={indicators.isPlaceholderData} />
      )}
    </div>
  );
}

/** Tarjetas, desgloses y comparación, cuando ya hay al menos un corte. */
function DistrictContent({ data, loading }: { data: DistrictIndicators; loading: boolean }) {
  const catalogs = useCatalogs();
  const { studentsTotal, studentsByStatus, freshness, graduates } = data;
  const graduatesRatio = ratioOf(graduates.latest.updated, graduates.latest.eligible);
  const campaign = data.campaignId
    ? data.campaigns.find((item) => item.campaignId === data.campaignId)
    : undefined;
  const localityName = (value: string) =>
    catalogs.data?.localities.find((locality) => String(locality.id) === value)?.name ?? 'Sin dato';

  return (
    // Atenuado mientras llegan los filtros nuevos: los números todavía son de los anteriores.
    <div aria-busy={loading} className={cn('flex flex-col gap-5', loading && 'opacity-60')}>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Colegios activos"
          value={countText(data.activeSchools)}
          hint="con datos en el último corte"
          icon={School}
        />
        <StatCard
          label="Estudiantes"
          value={countText(studentsTotal.latest)}
          hint={`${countText(studentsByStatus.latest.ALUMNI)} egresados`}
          icon={GraduationCap}
        />
        <StatCard
          label="Datos actualizados"
          value={ratioText(ratioOf(freshness.latest.GREEN, studentsTotal.latest))}
          hint={`${countText(freshness.latest.GREEN)} de ${countText(studentsTotal.latest)}`}
          icon={RefreshCw}
        >
          <FreshnessBar counts={freshness.latest} total={studentsTotal.latest} />
        </StatCard>
        <StatCard
          label="Graduados"
          value={ratioText(graduatesRatio)}
          hint={`${countText(graduates.latest.updated)} de ${countText(graduates.latest.eligible)} cumplieron`}
          icon={Award}
        >
          <ProgressBar value={(graduatesRatio ?? 0) * 100} label="Avance de Graduados" />
        </StatCard>
      </div>
      {campaign ? <DistrictCampaignCard campaign={campaign} /> : null}
      {catalogs.data ? (
        <NeighborhoodsCard
          rows={neighborhoodRows(data, catalogs.data.neighborhoods, catalogs.data.localities)}
          localityId={data.localityId}
        />
      ) : null}
      {/* Con una localidad elegida la API manda estos desgloses vacíos. */}
      {data.localityId === null ? (
        <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
          <LocalitiesCard data={data} localityName={localityName} />
          <LocalityOccupationCard data={data} localityName={localityName} />
        </div>
      ) : null}
      <SchoolsComparison schools={data.schools} withCampaign={data.campaignId !== null} />
    </div>
  );
}
