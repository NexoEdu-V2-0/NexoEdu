import { percentLabel, type ProgressPart } from '../follow-up.rules';

const RADIUS = 58;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
// Las puntas redondas se salen 6 a cada lado; con 14 queda un hueco visible de 2.
const GAP = 14;

const STROKES: Record<ProgressPart['key'], string> = {
  updated: 'stroke-baq-green-600',
  enrolled: 'stroke-baq-yellow-400',
  none: 'stroke-danger-700',
};
const DOTS: Record<ProgressPart['key'], string> = {
  updated: 'bg-baq-green-600',
  enrolled: 'bg-baq-yellow-400',
  none: 'bg-danger-700',
};

/** Dona de avance con su leyenda; la leyenda trae los números para quien no ve el color. */
export function ProgressDonut({ parts }: { parts: ProgressPart[] }) {
  const visible = parts.filter((part) => part.count > 0);
  const updated = percentLabel(parts.find((part) => part.key === 'updated')?.ratio ?? 0);
  return (
    <div className="flex flex-wrap items-center gap-x-9 gap-y-4 py-1">
      <svg
        role="img"
        aria-label={`Avance de la campaña: ${updated} actualizaron`}
        viewBox="0 0 150 150"
        className="mx-auto size-46 shrink-0 sm:mx-0"
      >
        <g fill="none" strokeWidth="12" transform="rotate(-90 75 75)">
          <circle cx="75" cy="75" r={RADIUS} className="stroke-baq-blue-50" />
          {visible.map((part, index) => {
            const start = visible.slice(0, index).reduce((sum, item) => sum + item.ratio, 0);
            // Un solo grupo cierra el círculo completo, sin hueco.
            const gap = visible.length > 1 ? GAP : 0;
            const length = Math.max(0.1, part.ratio * CIRCUMFERENCE - gap);
            return (
              <circle
                key={part.key}
                cx="75"
                cy="75"
                r={RADIUS}
                strokeLinecap={gap ? 'round' : 'butt'}
                strokeDasharray={`${length} ${CIRCUMFERENCE}`}
                strokeDashoffset={-(start * CIRCUMFERENCE + gap / 2)}
                className={STROKES[part.key]}
              />
            );
          })}
        </g>
        <text
          x="75"
          y="76"
          textAnchor="middle"
          className="fill-baq-blue-600 font-brand text-[28px] font-semibold"
        >
          {updated}
        </text>
        <text x="75" y="95" textAnchor="middle" className="fill-text-muted text-[10.5px]">
          actualizaron
        </text>
      </svg>
      <ul className="flex min-w-0 flex-[1_1_240px] flex-col gap-3">
        {parts.map((part) => (
          <li key={part.key} className="flex items-center gap-2.5 text-sm">
            <span
              className={`size-2.5 shrink-0 rounded-full ${DOTS[part.key]}`}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 text-text-secondary">{part.label}</span>
            <strong className="tabular-nums">{part.count.toLocaleString('es-CO')}</strong>
            <span className="w-11 text-right text-text-muted tabular-nums">
              {percentLabel(part.ratio)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
