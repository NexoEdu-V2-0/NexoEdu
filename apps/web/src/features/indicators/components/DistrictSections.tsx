import type { CampaignParticipationItem, DistrictIndicators, MaskedCount } from '@nexoedu/shared';
import { Briefcase, MapPin, Megaphone } from 'lucide-react';
import { CountUp } from '@/components/ui/intro-animation';
import { ProgressBar } from '@/components/ui/progress-bar';
import { cn } from '@/lib/utils';
import { occupationRatio } from '../district.rules';
import {
  countText,
  OCCUPATION_CLASSES,
  OCCUPATION_TEXT,
  OCCUPATIONS,
  ratioOf,
  ratioText,
} from '../indicators.rules';
import { DashboardSection } from './DashboardSection';

type LocalityName = (value: string) => string;

// El texto dentro de cada tramo: blanco solo sobre los dos azules oscuros.
const SEGMENT_TEXT: Record<(typeof OCCUPATIONS)[number], string> = {
  STUDYING: 'text-white',
  WORKING: 'text-white',
  BOTH: 'text-baq-blue-600',
  NEITHER: 'text-baq-blue-600',
};

/** % de datos actualizados de cada localidad, de mayor a menor. */
export function LocalitiesCard({
  data,
  localityName,
  className,
}: {
  data: DistrictIndicators;
  localityName: LocalityName;
  className?: string;
}) {
  const totals = new Map(data.studentsTotal.byLocality.map((row) => [row.value, row.count]));
  const rows = data.freshness.byLocality
    .map(({ value, counts }) => ({
      value,
      ratio: ratioOf(counts.GREEN, totals.get(value) ?? 0),
    }))
    .sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1));

  return (
    <DashboardSection
      title="Por localidad"
      icon={MapPin}
      description="% de datos actualizados, por localidad de residencia"
      className={className}
    >
      {/* La tarjeta queda tan alta como el semáforo: las barras se reparten el alto. */}
      <ul className="flex flex-1 flex-col justify-between gap-4">
        {rows.map(({ value, ratio }) => (
          <li key={value} className="flex flex-col gap-2">
            <span className="flex items-baseline justify-between gap-2.5 font-semibold tabular-nums">
              {localityName(value)}
              <span className="font-brand text-lg">
                <CountUp text={ratioText(ratio)} />
              </span>
            </span>
            <ProgressBar
              value={(ratio ?? 0) * 100}
              label={localityName(value)}
              tone="blue"
              className="h-3"
            />
          </li>
        ))}
      </ul>
    </DashboardSection>
  );
}

/** Ocupación de los egresados de cada localidad, en barras apiladas. */
export function LocalityOccupationCard({
  data,
  localityName,
}: {
  data: DistrictIndicators;
  localityName: LocalityName;
}) {
  const alumni = new Map(
    data.studentsByStatus.byLocality.map((row) => [row.value, row.counts.ALUMNI]),
  );
  return (
    <DashboardSection
      title="Ocupación de egresados por localidad"
      icon={Briefcase}
      action={
        <ul className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-[13px] text-text-secondary">
          {OCCUPATIONS.map((key) => (
            <li key={key} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={cn('size-2.5 rounded-full', OCCUPATION_CLASSES[key])}
              />
              {OCCUPATION_TEXT[key]}
            </li>
          ))}
        </ul>
      }
    >
      <ul className="flex flex-col gap-3.5">
        {data.alumniOccupation.byLocality.map(({ value, counts }) => {
          const total: MaskedCount = alumni.get(value) ?? 0;
          const parts = OCCUPATIONS.map((key) => ({
            key,
            ratio: occupationRatio(counts, key, total),
          }));
          return (
            <li
              key={value}
              className="grid items-center gap-1.5 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4"
            >
              <span className="font-semibold">{localityName(value)}</span>
              <div
                data-bar
                role="img"
                aria-label={`${localityName(value)}: ${parts
                  .map(({ key, ratio }) => `${OCCUPATION_TEXT[key]} ${ratioText(ratio)}`)
                  .join(', ')}`}
                className="flex h-5.5 gap-0.5 overflow-hidden rounded-md bg-baq-blue-50"
              >
                {parts.some(({ ratio }) => ratio) ? null : (
                  <span className="flex flex-1 items-center px-2 text-xs text-text-secondary">
                    {parts.some(({ ratio }) => ratio === null)
                      ? 'No se muestra: hay muy pocos egresados'
                      : 'Sin respuestas todavía'}
                  </span>
                )}
                {parts.map(({ key, ratio }) =>
                  ratio ? (
                    <span
                      key={key}
                      className={cn(
                        'flex min-w-0 items-center justify-center overflow-hidden rounded-md text-xs font-semibold whitespace-nowrap',
                        OCCUPATION_CLASSES[key],
                        SEGMENT_TEXT[key],
                      )}
                      style={{ flexGrow: ratio, flexBasis: 0 }}
                    >
                      {/* En un tramo muy angosto el número no cabe; queda en el aria-label. */}
                      {ratio >= 0.1 ? ratioText(ratio) : null}
                    </span>
                  ) : null,
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-[13px] text-text-secondary">Sobre los egresados que respondieron.</p>
    </DashboardSection>
  );
}

/** Participación de todo el distrito en la campaña elegida en el filtro. */
export function DistrictCampaignCard({
  campaign,
}: {
  campaign: CampaignParticipationItem<MaskedCount>;
}) {
  const { eligible, updated } = campaign.latest;
  const ratio = ratioOf(updated, eligible);
  return (
    <DashboardSection
      title={campaign.title}
      icon={Megaphone}
      description={`${ratioText(ratio)} del distrito actualizó (${countText(updated)} de ${countText(eligible)})`}
    >
      <ProgressBar value={(ratio ?? 0) * 100} label={campaign.title} tone="blue" />
      <p className="text-[13px] text-text-secondary">
        Es el total del distrito: las campañas no se dividen por localidad. El detalle de cada
        institución está en la columna «Participación» de la comparación.
      </p>
    </DashboardSection>
  );
}
