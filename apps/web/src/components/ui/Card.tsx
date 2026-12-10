import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** Propiedades de la tarjeta. */
export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Usa borde superior azul institucional. */
  institutional?: boolean;
  /** Habilita efecto de hover para tarjetas clicables. */
  interactive?: boolean;
}

/**
 * Contenedor tipo tarjeta. Sirve para agrupar contenido relacionado.
 */
export function Card({
  className,
  institutional = false,
  interactive = false,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        interactive ? 'card-interactive' : institutional ? 'card-institutional' : 'card',
        className,
      )}
      {...props}
    />
  );
}
