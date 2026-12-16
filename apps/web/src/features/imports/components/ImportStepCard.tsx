import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** Propiedades de la tarjeta de un paso. */
export interface ImportStepCardProps {
  /** Número del paso (1 a 4); con `done` se muestra un check en su lugar. */
  step?: number;
  /** El paso ya terminó (la tarjeta "Listo"). */
  done?: boolean;
  /** Título del paso (h2). */
  title: string;
  children: ReactNode;
}

/**
 * Tarjeta blanca de un paso de la carga: número en un círculo, título y contenido.
 * Sin `step` ni `done` es solo la tarjeta con título (vistas del historial).
 */
export function ImportStepCard({ step, done = false, title, children }: ImportStepCardProps) {
  const showMarker = done || step !== undefined;
  return (
    <Card className="gap-4 p-5 text-[15px]">
      <div className="flex items-center gap-3">
        {showMarker ? (
          <span
            aria-hidden="true"
            className={cn(
              'inline-flex size-8 shrink-0 items-center justify-center rounded-full font-bold text-white',
              done ? 'bg-baq-green-600' : 'bg-baq-blue-600',
            )}
          >
            {done ? <Check className="size-4" /> : step}
          </span>
        ) : null}
        <h2 className="font-brand text-xl leading-tight font-semibold text-baq-blue-600">
          {title}
        </h2>
      </div>
      {children}
    </Card>
  );
}
