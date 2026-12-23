import type { SchoolIndicators } from '@nexoedu/shared';
import { lazy, Suspense } from 'react';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton } from '@/components/ui/skeleton';
import { FRESHNESS_LABELS } from '@/features/students/students.rules';
import { cn } from '@/lib/utils';
import {
  countText,
  formatDay,
  freshnessTotal,
  freshnessTrend,
  LIGHT_CLASSES,
  LIGHTS,
  ratioOf,
  ratioText,
  trendChange,
} from '../indicators.rules';

// Recharts pesa bastante y solo lo usa el tablero: así no se descarga en el login.
const FreshnessDonut = lazy(() =>
  import('./FreshnessCharts').then((module) => ({ default: module.FreshnessDonut })),
);
const FreshnessTrend = lazy(() =>
  import('./FreshnessCharts').then((module) => ({ default: module.FreshnessTrend })),
);

/** Semáforo de vigencia: dona con sus números y la evolución del periodo. */
export function FreshnessCard({
  freshness,
  className,
}: {
  freshness: SchoolIndicators['freshness'];
  className?: string;
}) {
  const total = freshnessTotal(freshness.latest);
  const points = freshnessTrend(freshness.series);
  const change = trendChange(points);
  const first = points[0];
  const last = points[points.length - 1];

  return (
    <SectionCard
      title="Semáforo de vigencia"
      description={`${countText(total)} estudiantes`}
      className={className}
    >
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <div className="relative size-42 shrink-0" aria-hidden="true">
          <Suspense fallback={<Skeleton className="size-42 rounded-full" />}>
            <FreshnessDonut counts={freshness.latest} />
          </Suspense>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-brand text-[28px] leading-none font-semibold">
              {ratioText(ratioOf(freshness.latest.GREEN, total))}
            </span>
            <span className="mt-1 text-xs text-text-secondary">actualizados</span>
          </div>
        </div>
        <div className="flex w-full min-w-0 flex-col gap-3.5">
          <ul className="flex flex-col gap-0.5">
            {LIGHTS.map((light) => (
              <li key={light} className="flex min-h-8 items-center gap-2.5 tabular-nums">
                <span
                  aria-hidden="true"
                  className={cn('size-3 shrink-0 rounded', LIGHT_CLASSES[light])}
                />
                <span className="flex-1 font-semibold">{FRESHNESS_LABELS[light]}</span>
                <strong>{countText(freshness.latest[light])}</strong>
                <span className="w-11 text-right text-text-secondary">
                  {ratioText(ratioOf(freshness.latest[light], total))}
                </span>
              </li>
            ))}
          </ul>
          {change && first && last ? (
            <div className="flex flex-col gap-1 text-[13px] text-text-secondary">
              <p className="flex justify-between gap-2">
                <span>% actualizados en el periodo</span>
                <strong className="text-baq-blue-600">{change}</strong>
              </p>
              <div
                role="img"
                aria-label={`De ${first.percent} % a ${last.percent} % actualizados en el periodo`}
              >
                <Suspense fallback={<Skeleton className="h-18 w-full" />}>
                  <FreshnessTrend points={points} />
                </Suspense>
              </div>
              <p className="flex justify-between text-xs">
                <span>{formatDay(first.date, false)}</span>
                <span>{formatDay(last.date, false)}</span>
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </SectionCard>
  );
}
