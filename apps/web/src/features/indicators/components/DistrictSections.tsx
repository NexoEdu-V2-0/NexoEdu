import type { CampaignParticipationItem, DistrictIndicators, MaskedCount } from '@nexoedu/shared';
import { ProgressBar } from '@/components/ui/progress-bar';
import { SectionCard } from '@/components/ui/section-card';
import { cn } from '@/lib/utils';
import { occupationRatio } from '../district.rules';
import { countText, OCCUPATION_TEXT, OCCUPATIONS, ratioOf, ratioText } from '../indicators.rules';

type LocalityName = (value: string) => string;

const OCCUPATION_CLASSES: Record<(typeof OCCUPATIONS)[number], string> = {
  STUDYING: 'bg-data-blue-5',
  WORKING: 'bg-data-blue-3',
  BOTH: 'bg-data-blue-2',
  NEITHER: 'bg-data-orange-4',
};

/** % de datos actualizados de cada localidad, de mayor a menor. */
export function LocalitiesCard({
  data,
  localityName,
}: {
  data: DistrictIndicators;
  localityName: LocalityName;
}) {
  const totals = new Map(data.studentsTotal.byLocality.map((row) => [row.value, row.count]));
  const rows = data.freshness.byLocality
    .map(({ value, counts }) => ({
      value,
      ratio: ratioOf(counts.GREEN, totals.get(value) ?? 0),
    }))
    .sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1));

  return (
    <SectionCard
      title="Por localidad"
      description="% de datos actualizados, por localidad de residencia."
    >
      <ul className="flex flex-col gap-3.5">
        {rows.map(({ value, ratio }) => (
          <li key={value} className="flex flex-col gap-1">
            <span className="flex justify-between gap-2.5 font-semibold tabular-nums">
              {localityName(value)}
              <span>{ratioText(ratio)}</span>
            </span>
            <ProgressBar value={(ratio ?? 0) * 100} label={localityName(value)} tone="blue" />
          </li>
        ))}
      </ul>
    </SectionCard>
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
    <SectionCard title="Ocupación de egresados por localidad">
      <ul className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-[13px] text-text-secondary">
        {OCCUPATIONS.map((key) => (
          <li key={key} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn('size-2.5 rounded-[3px]', OCCUPATION_CLASSES[key])}
            />
            {OCCUPATION_TEXT[key]}
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-3.5">
        {data.alumniOccupation.byLocality.map(({ value, counts }) => {
          const total: MaskedCount = alumni.get(value) ?? 0;
          const parts = OCCUPATIONS.map((key) => ({
            key,
            ratio: occupationRatio(counts, key, total),
          }));
          const neither = parts.find((part) => part.key === 'NEITHER')?.ratio ?? null;
          return (
            <li key={value} className="flex flex-col gap-1.5">
              <span className="flex justify-between gap-2">
                <span className="font-semibold">{localityName(value)}</span>
                <span className="text-[13px] text-text-secondary">
                  Ni estudia ni trabaja {ratioText(neither)}
                </span>
              </span>
              <div
                role="img"
                aria-label={`${localityName(value)}: ${parts
                  .map(({ key, ratio }) => `${OCCUPATION_TEXT[key]} ${ratioText(ratio)}`)
                  .join(', ')}`}
                className="flex h-3.5 overflow-hidden rounded bg-baq-blue-100"
              >
                {parts.map(({ key, ratio }) => (
                  <span
                    key={key}
                    className={OCCUPATION_CLASSES[key]}
                    style={{ width: `${(ratio ?? 0) * 100}%` }}
                  />
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-[13px] text-text-secondary">Sobre los egresados que respondieron.</p>
    </SectionCard>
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
    <SectionCard
      title={campaign.title}
      description={`${ratioText(ratio)} del distrito actualizó (${countText(updated)} de ${countText(eligible)})`}
    >
      <ProgressBar value={(ratio ?? 0) * 100} label={campaign.title} tone="blue" />
      <p className="text-[13px] text-text-secondary">
        Es el total del distrito: las campañas no se dividen por localidad. El detalle de cada
        colegio está en la columna «Participación» de la comparación.
      </p>
    </SectionCard>
  );
}
