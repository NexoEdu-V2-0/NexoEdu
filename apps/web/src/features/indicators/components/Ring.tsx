import { CountUp } from '@/components/ui/intro-animation';
import { cn } from '@/lib/utils';

const RADIUS = 58;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Un tramo del anillo. */
export interface RingSegment {
  key: string;
  /** Parte del círculo, de 0 a 1. */
  ratio: number;
  /** Clase de color del trazo, por ejemplo `stroke-baq-green-600`. */
  className: string;
}

/** Propiedades de {@link Ring}. */
export interface RingProps {
  segments: RingSegment[];
  /** Cifra del centro, ya formateada. */
  value: string;
  /** Palabra bajo la cifra. */
  caption?: string;
  /** Grosor del trazo en unidades del dibujo (150 × 150). */
  thickness?: number;
  className?: string;
}

/**
 * Anillo de avance de los tableros. Es adorno: quien lo usa escribe los mismos
 * números en texto, así que el lector de pantalla lo salta.
 */
export function Ring({
  segments,
  value,
  caption,
  thickness = 12,
  className = 'size-42',
}: RingProps) {
  const visible = segments.filter((segment) => segment.ratio > 0);
  return (
    <div aria-hidden="true" className={cn('relative shrink-0', className)}>
      <svg viewBox="0 0 150 150" className="size-full">
        <g fill="none" strokeWidth={thickness} transform="rotate(-90 75 75)">
          <circle cx="75" cy="75" r={RADIUS} className="stroke-baq-blue-50" />
          {visible.map((segment, index) => {
            const start = visible.slice(0, index).reduce((sum, item) => sum + item.ratio, 0);
            // Las puntas redondas se salen medio trazo a cada lado: se descuenta para
            // no dibujar de más. Entre varios tramos, 2 extra dejan un hueco visible.
            const round = segment.ratio < 1;
            const trim = round ? thickness + (visible.length > 1 ? 2 : 0) : 0;
            const length = Math.max(0.1, segment.ratio * CIRCUMFERENCE - trim);
            return (
              <circle
                key={segment.key}
                data-arc
                cx="75"
                cy="75"
                r={RADIUS}
                strokeLinecap={round ? 'round' : 'butt'}
                strokeDasharray={`${length} ${CIRCUMFERENCE}`}
                strokeDashoffset={-(start * CIRCUMFERENCE + trim / 2)}
                className={segment.className}
              />
            );
          })}
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className={cn(
            'font-brand leading-none font-semibold',
            caption ? 'text-[28px]' : 'text-[15px]',
          )}
        >
          <CountUp text={value} />
        </span>
        {caption ? <span className="mt-1 text-xs text-text-secondary">{caption}</span> : null}
      </div>
    </div>
  );
}
