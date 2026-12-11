import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** Variantes visuales del botón. */
export type ButtonVariant = 'primary' | 'accent' | 'highlight' | 'outline' | 'ghost';

/** Propiedades del botón base. */
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Estilo visual. Por defecto `primary`. */
  variant?: ButtonVariant;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'btn-primary',
  accent: 'btn-accent',
  highlight: 'btn-highlight',
  outline: 'btn-outline',
  ghost: 'btn-ghost',
};

/**
 * Botón institucional. Usa los tokens del sistema de diseño y no estilos propios.
 * Acepta todas las props nativas de `<button>`.
 */
export function Button({ variant = 'primary', className, type = 'button', ...props }: ButtonProps) {
  return (
    <button type={type} className={cn('btn', variantClasses[variant], className)} {...props} />
  );
}
