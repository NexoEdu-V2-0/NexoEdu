import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** Propiedades del esqueleto de carga. */
export type SkeletonProps = HTMLAttributes<HTMLDivElement>;

/**
 * Bloque animado que reserva espacio mientras cargan los datos.
 */
export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      className={cn('animate-pulse rounded-lg bg-baq-blue-100', className)}
      aria-hidden="true"
      {...props}
    />
  );
}
