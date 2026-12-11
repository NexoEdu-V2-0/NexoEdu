import type { ReactNode } from 'react';
import { Field, FieldDescription, FieldError, FieldLabel } from './field';

/** Propiedades del contenedor de campo de formulario. */
export interface FormFieldProps {
  /** Texto de la etiqueta. */
  label: string;
  /** Id del control asociado (para `htmlFor`). */
  htmlFor?: string;
  /** Mensaje de error de validación. */
  error?: string;
  /** Texto de ayuda opcional. */
  hint?: string;
  /** Control del formulario (input, select, etc.). */
  children: ReactNode;
}

/**
 * Atajo sobre `Field` de shadcn/ui: etiqueta, control, ayuda y error en un solo
 * componente, que es lo que repiten todos los formularios con react-hook-form.
 * Para casos raros (varios controles, layout horizontal) usa `Field` directo.
 */
export function FormField({ label, htmlFor, error, hint, children }: FormFieldProps) {
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
      {children}
      {hint && !error ? <FieldDescription>{hint}</FieldDescription> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </Field>
  );
}
