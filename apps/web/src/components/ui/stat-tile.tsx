import type { ComponentType } from 'react';
import { cn } from '@/lib/utils';
import { CountUp } from './intro-animation';
import { Skeleton } from './skeleton';
import type { StatIllustrationProps } from './stat-illustrations';

const TONES = {
  blue: 'bg-baq-blue-500 text-white',
  azure: 'bg-data-blue-5 text-white',
  yellow: 'bg-baq-yellow-400 text-baq-blue-600',
  green: 'bg-baq-green-600 text-white',
  red: 'bg-danger-700 text-white',
} as const;

/** Propiedades de {@link StatTile}. */
export interface StatTileProps {
  label: string;
  /** Valor ya formateado. Sin valor muestra el esqueleto de carga. */
  value?: string;
  /** Línea de apoyo que aclara qué se cuenta. */
  hint?: string;
  tone: keyof typeof TONES;
  /** Ilustración de la esquina; es solo adorno. */
  illustration: ComponentType<StatIllustrationProps>;
}

/** Cifra grande sobre un color sólido, con una ilustración de fondo en la esquina. */
export function StatTile({ label, value, hint, tone, illustration: Illustration }: StatTileProps) {
  return (
    <div
      className={cn(
        '@container relative min-h-29 min-w-0 overflow-hidden rounded-[20px] px-5 py-4.5',
        TONES[tone],
      )}
    >
      {/* En tarjetas angostas (dos por fila en el celular) va más pequeña y el texto
          le deja sitio abajo, para que no quede encima de ella. */}
      <Illustration className="absolute -right-2 -bottom-1.5 h-24 w-32 @max-[10rem]:h-14 @max-[10rem]:w-19" />
      <dt className="relative text-sm font-semibold">{label}</dt>
      <dd className="relative @max-[10rem]:pb-9">
        {value === undefined ? (
          <Skeleton className="mt-2 h-8 w-16 bg-white/30" />
        ) : (
          <span className="mt-1 block font-brand text-4xl leading-tight font-semibold">
            <CountUp text={value} />
          </span>
        )}
        {/* Angosta, para que no pise la ilustración. */}
        {hint ? <span className="mt-1 block max-w-32 text-[13px] leading-snug">{hint}</span> : null}
      </dd>
    </div>
  );
}
