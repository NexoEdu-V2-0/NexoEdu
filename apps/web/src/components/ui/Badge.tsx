import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** Variantes de color del badge. */
export type BadgeVariant = 'blue' | 'green' | 'yellow' | 'red';

/** Propiedades del badge. */
export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  /** Variante visual. */
  variant?: BadgeVariant;
}

const variantClasses: Record<BadgeVariant, string> = {
  blue: 'badge-blue',
  green: 'badge-green',
  yellow: 'badge-yellow',
  red: 'badge-red',
};

/**
 * Etiqueta pequeña para estados o categorías.
 */
export function Badge({ className, variant = 'blue', ...props }: BadgeProps) {
  return <span className={cn('badge', variantClasses[variant], className)} {...props} />;
}
