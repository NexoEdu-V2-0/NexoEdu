import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** Propiedades del campo de texto. */
export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Marca visual de error para accesibilidad y estilo. */
  hasError?: boolean;
}

/**
 * Campo de texto base. Reenvía el ref para integrarse con react-hook-form.
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, hasError = false, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={hasError || undefined}
      className={cn(
        'input',
        hasError && 'border-status-danger focus:border-status-danger focus:ring-danger-100',
        className,
      )}
      {...props}
    />
  );
});
