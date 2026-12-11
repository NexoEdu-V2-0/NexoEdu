import { forwardRef, type SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** Opción de un selector. */
export interface SelectOption {
  /** Valor que se envía/guarda. */
  value: string;
  /** Texto visible para la persona. */
  label: string;
}

/** Propiedades del selector. */
export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  /** Opciones a mostrar. */
  options: SelectOption[];
  /** Texto inicial cuando no hay selección. */
  placeholder?: string;
  /** Marca visual de error. */
  hasError?: boolean;
}

/**
 * Selector base. Reenvía el ref para integrarse con react-hook-form.
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, options, placeholder, hasError = false, ...props },
  ref,
) {
  return (
    <select
      ref={ref}
      aria-invalid={hasError || undefined}
      className={cn(
        'select',
        hasError && 'border-status-danger focus:border-status-danger focus:ring-danger-100',
        className,
      )}
      {...props}
    >
      {placeholder ? <option value="">{placeholder}</option> : null}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
});
