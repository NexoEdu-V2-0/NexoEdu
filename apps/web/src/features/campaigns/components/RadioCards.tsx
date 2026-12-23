import { cn } from '@/lib/utils';

/** Propiedades de {@link RadioCards}. */
export interface RadioCardsProps<T extends string> {
  /** Nombre del grupo de radios. */
  name: string;
  label: string;
  /** Oculta la etiqueta a la vista cuando el título de la sección ya lo dice. */
  hideLabel?: boolean;
  required?: boolean;
  /** Pone las opciones en dos columnas (una en el celular); para textos cortos. */
  twoColumns?: boolean;
  options: { value: T; label: string; hint?: string }[];
  value: T | '';
  onChange: (value: T) => void;
  disabled?: boolean;
  error?: string;
}

/** Opciones excluyentes en filas grandes, cómodas de tocar en el celular. */
export function RadioCards<T extends string>({
  name,
  label,
  hideLabel,
  required,
  twoColumns,
  options,
  value,
  onChange,
  disabled,
  error,
}: RadioCardsProps<T>) {
  return (
    <fieldset
      disabled={disabled}
      className={twoColumns ? 'grid gap-2 sm:grid-cols-2' : 'flex flex-col gap-2'}
    >
      <legend className={hideLabel ? 'sr-only' : 'mb-1.5 font-medium'}>
        {label}
        {required ? (
          <span className="text-danger-700" aria-hidden="true">
            {' '}
            *
          </span>
        ) : null}
      </legend>
      {options.map((option) => (
        <label
          key={option.value}
          className={cn(
            'flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:cursor-not-allowed',
            value === option.value
              ? 'border-baq-blue-600 bg-baq-blue-50'
              : 'border-border-subtle bg-white',
          )}
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="size-5 shrink-0 accent-baq-blue-600 outline-none"
          />
          <span className="font-semibold">
            {option.label}
            {option.hint ? (
              <span className="block text-[13px] font-normal text-text-muted">{option.hint}</span>
            ) : null}
          </span>
        </label>
      ))}
      {error ? (
        <p role="alert" className="col-span-full text-[13px] text-danger-700">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
