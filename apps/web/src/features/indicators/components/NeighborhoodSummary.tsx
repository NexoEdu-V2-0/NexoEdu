import type { NeighborhoodRow } from '../district.rules';
import { countText, ratioText } from '../indicators.rules';
import { FreshnessBar, FreshnessLegend } from './FreshnessBar';

/** Ficha del barrio elegido. */
export function NeighborhoodSummary({ row }: { row: NeighborhoodRow }) {
  const facts = [
    { label: 'Estudiantes', value: countText(row.students) },
    { label: 'Datos actualizados', value: ratioText(row.updated) },
    { label: 'Ni estudia ni trabaja', value: ratioText(row.neither) },
  ];
  return (
    <div aria-live="polite" className="flex flex-col gap-3">
      <div className="pr-9">
        <p className="text-[13px] text-text-secondary">Barrio · {row.locality}</p>
        <h3 className="font-brand text-lg leading-snug font-semibold text-baq-blue-600">
          {row.name}
        </h3>
      </div>
      <dl className="flex flex-col gap-2">
        {facts.map(({ label, value }) => (
          <div key={label} className="flex items-baseline justify-between gap-3">
            <dt className="text-text-secondary">{label}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {row.freshness ? (
        <>
          <FreshnessBar counts={row.freshness} total={row.students} />
          <FreshnessLegend />
        </>
      ) : null}
    </div>
  );
}
