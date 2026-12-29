import type { FreshnessLight, MaskedCount, SchoolIndicators } from '@nexoedu/shared';
import { ChartPie } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { FRESHNESS_LABELS } from '@/features/students/students.rules';
import { cn } from '@/lib/utils';
import {
  countText,
  freshnessTrend,
  LIGHT_CLASSES,
  LIGHTS,
  ratioOf,
  ratioText,
  trendChange,
  type Period,
} from '../indicators.rules';
import { PeriodFilter } from './DashboardParts';
import { DashboardSection } from './DashboardSection';
import { Ring } from './Ring';

// Recharts pesa bastante y solo lo usa el tablero: así no se descarga en el login.
const FreshnessTrend = lazy(() =>
  import('./FreshnessCharts').then((module) => ({ default: module.FreshnessTrend })),
);

const STROKES: Record<FreshnessLight, string> = {
  GREEN: 'stroke-baq-green-600',
  YELLOW: 'stroke-baq-yellow-500',
  RED: 'stroke-danger-700',
};

/** Propiedades de {@link FreshnessCard}. */
export interface FreshnessCardProps {
  /** Conteos de hoy; en el distrito alguno puede venir como "menos de 5". */
  latest: Record<FreshnessLight, MaskedCount>;
  /** Total de estudiantes, con el que salen los porcentajes. */
  total: MaskedCount;
  series: SchoolIndicators['freshness']['series'];
  period: Period;
  onPeriodChange: (period: Period) => void;
  className?: string;
}

/** Semáforo de vigencia: anillo con sus números y la evolución del periodo. */
export function FreshnessCard({
  latest,
  total,
  series,
  period,
  onPeriodChange,
  className,
}: FreshnessCardProps) {
  const points = freshnessTrend(series);
  const change = trendChange(points);
  const first = points[0];
  const last = points[points.length - 1];

  return (
    <DashboardSection
      title="Semáforo de vigencia"
      icon={ChartPie}
      description={`${countText(total)} estudiantes`}
      className={className}
    >
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:gap-9">
        <Ring
          segments={LIGHTS.map((light) => ({
            key: light,
            ratio: ratioOf(latest[light], total) ?? 0,
            className: STROKES[light],
          }))}
          value={ratioText(ratioOf(latest.GREEN, total))}
          caption="actualizados"
        />
        <ul className="flex w-full min-w-0 flex-col gap-2">
          {LIGHTS.map((light) => (
            <li key={light} className="flex min-h-8 items-center gap-3 tabular-nums">
              <span
                aria-hidden="true"
                className={cn('size-2.5 shrink-0 rounded-full', LIGHT_CLASSES[light])}
              />
              <span className="flex-1 text-text-secondary">{FRESHNESS_LABELS[light]}</span>
              <strong>{countText(latest[light])}</strong>
              <span className="w-11 text-right text-text-muted">
                {ratioText(ratioOf(latest[light], total))}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-3 border-t border-border-subtle pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-semibold">
            Datos actualizados
            {change ? <Badge variant="green">{change}</Badge> : null}
          </p>
          <PeriodFilter value={period} onChange={onPeriodChange} />
        </div>
        {/* Está en esta tarjeta por diseño, pero no filtra solo el semáforo. */}
        <p className="text-[13px] text-text-muted">El periodo cambia todo el tablero y el Excel.</p>
        {change && first && last ? (
          <div
            role="img"
            aria-label={`De ${first.percent} % a ${last.percent} % actualizados en el periodo`}
          >
            <Suspense fallback={<Skeleton className="h-34 w-full" />}>
              <FreshnessTrend points={points} />
            </Suspense>
          </div>
        ) : (
          <p className="text-sm text-text-secondary">
            Todavía no hay dos cortes en este periodo para mostrar la evolución.
          </p>
        )}
      </div>
    </DashboardSection>
  );
}
