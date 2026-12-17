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
  /** Muestra el asterisco rojo de campo obligatorio (solo visual; la regla está en el zod). */
  required?: boolean;
  /** Añade "(opcional)" a la etiqueta. */
  optional?: boolean;
  /** Control del formulario (input, select, etc.). */
  children: ReactNode;
}

/**
 * Atajo sobre `Field` de shadcn/ui: etiqueta, control, ayuda y error en un solo
 * componente, que es lo que repiten todos los formularios con react-hook-form.
 * Para casos raros (varios controles, layout horizontal) usa `Field` directo.
 */
export function FormField({
  label,
  htmlFor,
  error,
  hint,
  required,
  optional,
  children,
}: FormFieldProps) {
  return (
    // Medidas del sistema de diseño: etiqueta de 15 px y ayuda o error de 13 px.
    // Con error, `Field` pinta de rojo la etiqueta y el texto; el borde lo pone el control.
    <Field data-invalid={error ? true : undefined} className="gap-1.5">
      <FieldLabel htmlFor={htmlFor} className="text-[15px]">
        {label}
        {required ? (
          <span className="text-danger-700" aria-hidden="true">
            *
          </span>
        ) : null}
        {optional ? <span className="font-normal text-text-muted">(opcional)</span> : null}
      </FieldLabel>
      {children}
      {hint && !error ? <FieldDescription className="text-[13px]">{hint}</FieldDescription> : null}
      {error ? <FieldError className="text-[13px]">{error}</FieldError> : null}
    </Field>
  );
}
