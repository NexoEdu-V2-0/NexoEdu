import type { ReactNode } from 'react';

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
 * Envuelve un control con su etiqueta, ayuda y mensaje de error.
 * Mantiene la accesibilidad básica al asociar label y control.
 */
export function FormField({ label, htmlFor, error, hint, children }: FormFieldProps) {
  return (
    <div className="space-y-1.5">
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && !error ? <p className="text-xs text-text-muted">{hint}</p> : null}
      {error ? <p className="text-xs font-medium text-status-danger">{error}</p> : null}
    </div>
  );
}
