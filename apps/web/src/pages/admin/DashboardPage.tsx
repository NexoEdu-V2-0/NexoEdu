import { CampaignOrigin, type SchoolIndicators } from '@nexoedu/shared';
import { Award, ChartColumn, GraduationCap, Megaphone, RefreshCw } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ProgressBar } from '@/components/ui/progress-bar';
import { useCampaigns } from '@/features/campaigns/api';
import { downloadSchoolXlsx, useSchoolIndicators } from '@/features/indicators/api';
import {
  CutoffDate,
  DashboardSkeleton,
  ExportExcelButton,
  PeriodFilter,
} from '@/features/indicators/components/DashboardParts';
import { FreshnessBar } from '@/features/indicators/components/FreshnessBar';
import { FreshnessCard } from '@/features/indicators/components/FreshnessCard';
import {
  CampaignsCard,
  GradesCard,
  GraduatesGroupsCard,
  OccupationCard,
} from '@/features/indicators/components/SchoolSections';
import { StatCard } from '@/features/indicators/components/StatCard';
import {
  activeCampaignsHint,
  countText,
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
        title="Tablero del colegio"
        meta={
          <div className="flex w-full flex-col gap-2">
            {user?.tenantName ? <span>{user.tenantName}</span> : null}
            {data ? <CutoffDate date={data.lastMetricDate} /> : null}
          </div>
        }
        actions={
          <>
            <PeriodFilter value={period} onChange={changePeriod} />
            {data?.lastMetricDate ? (
              <ExportExcelButton download={() => downloadSchoolXlsx(range)} />
            ) : null}
          </>
        }
      />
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
        <EmptyState
          icon={<ChartColumn />}
          title="Todavía no hay indicadores"
          description="Los números se calculan una vez al día con los datos de tus estudiantes. Cuando pase el primer cálculo, aquí verás el semáforo, las campañas y los egresados."
          action={
            <Link to="/admin/students" className={buttonVariants({ variant: 'outline' })}>
              Ir a Estudiantes
            </Link>
          }
        />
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
    <div aria-busy={loading} className={cn('flex flex-col gap-5', loading && 'opacity-60')}>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Estudiantes"
          value={countText(studentsTotal.latest)}
          hint={`de ellos ${countText(studentsByStatus.latest.ALUMNI)} egresados`}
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
          hint={`${countText(graduates.latest.updated)} de ${countText(graduates.latest.eligible)} · faltan ${countText(missingOf(graduates.latest.eligible, graduates.latest.updated) ?? 0)}`}
          icon={Award}
        >
          <ProgressBar value={(graduatesRatio ?? 0) * 100} label="Avance de Graduados" />
        </StatCard>
        <StatCard
          label="Campañas activas"
          value={countText(data.campaigns.filter((campaign) => campaign.active).length)}
          hint={activeCampaignsHint(data.campaigns)}
          icon={Megaphone}
        />
      </div>
      {/* En el celular las dos columnas desaparecen (`contents`) y manda el orden
          de docs/indicators/tableros.md; en escritorio cada tarjeta va en la suya. */}
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
          <FreshnessCard freshness={freshness} className="order-1" />
          <GradesCard grades={freshness.byGrade} className="order-5" />
        </div>
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
          <CampaignsCard campaigns={data.campaigns} className="order-3 lg:order-1" />
          <GraduatesGroupsCard
            graduates={graduates}
            followUpPath={graduatesId ? `/admin/campaigns/${graduatesId}` : '/admin/campaigns'}
            className="order-2"
          />
          <OccupationCard occupation={data.alumniOccupation} className="order-4" />
        </div>
      </div>
    </div>
  );
}
