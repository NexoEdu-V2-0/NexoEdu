import type { FreshnessLight, MaskedCount } from '@nexoedu/shared';
import { FRESHNESS_LABELS } from '@/features/students/students.rules';
import { cn } from '@/lib/utils';
import { LIGHT_CLASSES, LIGHTS, ratioOf } from '../indicators.rules';

/**
 * Barra apilada del semáforo. Es adorno: quien la usa pone el número en texto.
 *
 * @param props.total Total de estudiantes; un color oculto ("menos de 5") no se pinta.
 */
export function FreshnessBar({
  counts,
  total,
  className,
}: {
  counts: Record<FreshnessLight, MaskedCount>;
  total: MaskedCount;
  className?: string;
}) {
  return (
    <div
      data-bar
      aria-hidden="true"
      className={cn('flex h-2 overflow-hidden rounded-full bg-baq-blue-100', className)}
    >
      {LIGHTS.map((light) => (
        <span
          key={light}
          className={LIGHT_CLASSES[light]}
          style={{ width: `${(ratioOf(counts[light], total) ?? 0) * 100}%` }}
        />
      ))}
    </div>
  );
}

/** Leyenda de los tres colores con su nombre. */
export function FreshnessLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-text-secondary">
      {LIGHTS.map((light) => (
        <li key={light} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={cn('size-2.5 rounded-[3px]', LIGHT_CLASSES[light])} />
          {FRESHNESS_LABELS[light]}
        </li>
      ))}
    </ul>
  );
}
