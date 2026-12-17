import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * Área de texto con las mismas medidas y estados que `Input` (borde, foco y
 * error). Se puede agrandar a lo alto.
 */
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'w-full min-w-0 resize-y rounded-[10px] border border-input bg-white px-3 py-2.5 text-[15px] leading-relaxed transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20',
        className,
      )}
      {...props}
    />
  );
}

/** Propiedades de {@link CharacterCount}. */
export interface CharacterCountProps {
  /** Caracteres escritos. */
  count: number;
  /** Máximo permitido; sale de una constante de `@nexoedu/shared`, nunca un número suelto. */
  max: number;
}

const numberFormat = new Intl.NumberFormat('es-CO');

/**
 * Contador "1.041 / 20.000 caracteres" bajo un `Textarea`. Se pone rojo si
 * se pasa del máximo. Se anuncia con `aria-live` solo cuando se pasa, para no
 * leer cada tecla.
 */
export function CharacterCount({ count, max }: CharacterCountProps) {
  const over = count > max;
  return (
    <span
      aria-live={over ? 'polite' : 'off'}
      className={cn('shrink-0 tabular-nums', over ? 'font-semibold text-danger-700' : undefined)}
    >
      {numberFormat.format(count)} / {numberFormat.format(max)} caracteres
    </span>
  );
}
