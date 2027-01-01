import { CampaignOrigin, type SchoolIndicators } from '@nexoedu/shared';
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { IntroAnimation } from '@/components/ui/intro-animation';
import {
  CheckIllustration,
  GraduationIllustration,
  MegaphoneIllustration,
  PeopleIllustration,
} from '@/components/ui/stat-illustrations';
import { StatTile } from '@/components/ui/stat-tile';
import { useCampaigns } from '@/features/campaigns/api';
import { downloadSchoolXlsx, useSchoolIndicators } from '@/features/indicators/api';
import {
  CutoffDate,
  DashboardSkeleton,
  ExportExcelButton,
  PeriodFilter,
} from '@/features/indicators/components/DashboardParts';
import { DashboardEmpty } from '@/features/indicators/components/DashboardEmpty';
import { FreshnessCard } from '@/features/indicators/components/FreshnessCard';
import {
  CampaignsCard,
  GradesCard,
  GraduatesGroupsCard,
  OccupationCard,
} from '@/features/indicators/components/SchoolSections';
import {
  activeCampaignsHint,
  countText,
  freshnessTotal,
  missingOf,
  parsePeriod,
  periodRange,
  ratioOf,
  ratioText,
  type Period,
} from '@/features/indicators/indicators.rules';
import { toastApiError } from '@/lib/api/errors';
import { useViewedUser } from '@/lib/support/use-support-mode';
import { cn } from '@/lib/utils';

/** Tablero del colegio (`/admin/dashboard`), la página de inicio del admin. */
export function DashboardPage() {
  const user = useViewedUser();
  const [searchParams, setSearchParams] = useSearchParams();
  const period = parsePeriod(searchParams);
  const range = periodRange(period, new Date());
  const indicators = useSchoolIndicators(range);
  const data = indicators.data;

  useEffect(() => {
    if (indicators.error) toastApiError(indicators.error);
  }, [indicators.error]);

  function changePeriod(next: Period) {
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current);
        params.set('period', next);
        return params;
      },
      { replace: true },
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Tablero de la institución"
        meta={
          <>
            {user?.tenantName ? <span>{user.tenantName}</span> : null}
            {data ? <CutoffDate date={data.lastMetricDate} /> : null}
          </>
        }
        actions={
          data?.lastMetricDate ? (
            <ExportExcelButton download={() => downloadSchoolXlsx(range)} />
          ) : undefined
        }
      />
      {/* Fuera del contenido: el periodo cambia todo lo de abajo y el Excel, y se puede
          cambiar aunque no haya datos o falle la consulta. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-brand text-xl font-semibold text-baq-blue-600">
          Cifras de la institución
        </h2>
        <PeriodFilter value={period} onChange={changePeriod} />
      </div>
      {indicators.isPending ? (
        <DashboardSkeleton />
      ) : !data ? (
        <EmptyState
          title="No pudimos cargar los indicadores"
          description="Revisa tu conexión e intenta de nuevo."
          action={
            <Button variant="outline" size="lg" onClick={() => indicators.refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : !data.lastMetricDate ? (
        <DashboardEmpty />
      ) : (
        <DashboardContent data={data} loading={indicators.isPlaceholderData} />
      )}
    </div>
  );
}

/** Tarjetas y gráficas, cuando ya hay al menos un corte. */
function DashboardContent({ data, loading }: { data: SchoolIndicators; loading: boolean }) {
  // El tablero no trae el id de Graduados; sale de la lista de campañas.
  const campaigns = useCampaigns(CampaignOrigin.INSTITUTIONAL);
  const graduatesId = campaigns.data?.find((campaign) => campaign.isSystemCampaign)?.id;
  const { studentsTotal, studentsByStatus, freshness, graduates } = data;
  const graduatesRatio = ratioOf(graduates.latest.updated, graduates.latest.eligible);

  // Atenuado mientras llega el otro periodo: los números todavía son del anterior.
  return (
    <IntroAnimation
      aria-busy={loading}
      className={cn('flex flex-col gap-5', loading && 'opacity-60')}
    >
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile
          label="Estudiantes"
          value={countText(studentsTotal.latest)}
          hint={`${countText(studentsByStatus.latest.ALUMNI)} son egresados`}
          tone="blue"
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
          hint={`${countText(graduates.latest.updated)} de ${countText(graduates.latest.eligible)}, faltan ${countText(missingOf(graduates.latest.eligible, graduates.latest.updated) ?? 0)}`}
          tone="yellow"
          illustration={GraduationIllustration}
        />
        <StatTile
          label="Campañas activas"
          value={countText(data.campaigns.filter((campaign) => campaign.active).length)}
          hint={activeCampaignsHint(data.campaigns)}
          tone="azure"
          illustration={MegaphoneIllustration}
        />
      </dl>
      <div className="grid gap-5 xl:grid-cols-12">
        <FreshnessCard
          latest={freshness.latest}
          total={freshnessTotal(freshness.latest)}
          series={freshness.series}
          className="xl:col-span-7"
        />
        <GraduatesGroupsCard
          graduates={graduates}
          followUpPath={graduatesId ? `/admin/campaigns/${graduatesId}` : '/admin/campaigns'}
          className="xl:col-span-5"
        />
      </div>
      {/* En el celular las campañas van antes que el detalle por grado. */}
      <div className="flex flex-col gap-5 xl:grid xl:grid-cols-2">
        <CampaignsCard campaigns={data.campaigns} />
        <GradesCard grades={freshness.byGrade} className="xl:order-first xl:col-span-2" />
        <OccupationCard occupation={data.alumniOccupation} />
      </div>
    </IntroAnimation>
  );
}
