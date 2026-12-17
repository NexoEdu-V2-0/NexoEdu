import {
  FRESHNESS_GREEN_MAX_DAYS,
  FRESHNESS_YELLOW_MAX_DAYS,
  type FreshnessLight,
} from '@nexoedu/shared';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const tones: Record<FreshnessLight, string> = {
  GREEN: 'bg-baq-green-50 ring-baq-green-100',
  YELLOW: 'bg-baq-yellow-50/50 ring-baq-yellow-200',
  RED: 'bg-danger-50 ring-danger-200',
};

/** Propiedades de la tarjeta de vigencia. */
export interface FreshnessCardProps {
  title: string;
  /** Color del semáforo, que tiñe la tarjeta. */
  status: FreshnessLight;
  /** Cuándo se actualizaron los datos. */
  children: ReactNode;
}

/** Vigencia de los datos con la explicación de los colores. */
export function FreshnessCard({ title, status, children }: FreshnessCardProps) {
  return (
    <Card className={cn('gap-2.5 p-5 text-[15px]', tones[status])}>
      <h2 className="font-brand text-xl font-semibold text-baq-blue-600">{title}</h2>
      <p>{children}</p>
      <p className="text-[13px] text-text-secondary">
        Verde hasta {FRESHNESS_GREEN_MAX_DAYS} días, amarillo de {FRESHNESS_GREEN_MAX_DAYS + 1} a{' '}
        {FRESHNESS_YELLOW_MAX_DAYS} y rojo con más de {FRESHNESS_YELLOW_MAX_DAYS} días o si nunca se
        actualizaron.
      </p>
    </Card>
  );
}
