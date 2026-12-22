import { CircleAlert } from 'lucide-react';
import { useId, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** Propiedades de {@link Checkbox}. */
export interface CheckboxProps extends Omit<ComponentProps<'input'>, 'type'> {
  /** Obligatoria porque la casilla va sola, sin texto a la vista. */
  'aria-label': string;
  /** Raya en vez de chulo: hay algunas filas marcadas, pero no todas. */
  indeterminate?: boolean;
}

/** Casilla sola, para elegir filas de una tabla. */
export function Checkbox({ indeterminate = false, className, ...props }: CheckboxProps) {
  return (
    <input
      type="checkbox"
      // `indeterminate` no existe como atributo de HTML, solo como propiedad.
      ref={(input) => {
        if (input) input.indeterminate = indeterminate;
      }}
      className={cn('block size-5 shrink-0 accent-baq-blue-600', className)}
      {...props}
    />
  );
}

/** Propiedades de {@link CheckboxField}. */
export interface CheckboxFieldProps extends Omit<ComponentProps<'input'>, 'type'> {
  /** Texto de la casilla, en negrita. */
  label: string;
  /** Línea gris bajo la etiqueta (por ejemplo, "Guardamos la versión que aceptas y la fecha."). */
  hint?: string;
  /** Mensaje de validación; pinta el borde rojo. */
  error?: string;
}

/**
 * Casilla con etiqueta, ayuda y error (casilla de aceptación del diseño).
 * Usa el `input` nativo, así se conecta con `register` de react-hook-form y
 * el navegador se encarga del teclado y del lector de pantalla.
 *
 * Toda el área (44 px de alto) se puede tocar en el celular.
 */
export function CheckboxField({ label, hint, error, className, id, ...props }: CheckboxFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;

  return (
    <div className={className}>
      <div className="flex min-h-11 items-start gap-2.5">
        <input
          id={inputId}
          type="checkbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="mt-0.5 size-5 shrink-0 accent-baq-blue-600 aria-invalid:outline-2 aria-invalid:outline-offset-1 aria-invalid:outline-destructive"
          {...props}
        />
        <label htmlFor={inputId} className="text-[15px] leading-snug font-semibold">
          {label}
          {hint ? (
            <span className="mt-0.5 block text-[13px] font-normal text-muted-foreground">
              {hint}
            </span>
          ) : null}
        </label>
      </div>
      {error ? (
        <p
          id={errorId}
          role="alert"
          className={cn('mt-1 ml-7.5 flex items-center gap-1.5 text-[13px] text-danger-700')}
        >
          <CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
