import { Check } from 'lucide-react';
import { useId } from 'react';
import { Button } from '@/components/ui/button';

/** Propiedades de {@link ToggleChips}. */
export interface ToggleChipsProps<T extends string | number> {
  label: string;
  options: { value: T; label: string }[];
  selected: T[];
  onChange: (selected: T[]) => void;
  disabled?: boolean;
  error?: string;
  /** Muestra el atajo "Seleccionar todos / Quitar todos" junto al título. */
  selectAll?: boolean;
}

/** Grupo de píldoras para elegir varias opciones (grados, estados, localidades). */
export function ToggleChips<T extends string | number>({
  label,
  options,
  selected,
  onChange,
  disabled,
  error,
  selectAll,
}: ToggleChipsProps<T>) {
  const labelId = useId();
  const allSelected = options.every((option) => selected.includes(option.value));
  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <span id={labelId} className="font-medium">
          {label}
        </span>
        {selectAll && !disabled ? (
          <Button
            type="button"
            variant="text"
            size="inline"
            onClick={() => onChange(allSelected ? [] : options.map((option) => option.value))}
          >
            {allSelected ? 'Quitar todos' : 'Seleccionar todos'}
          </Button>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const active = selected.includes(option.value);
          return (
            <Button
              key={option.value}
              type="button"
              size="lg"
              variant={active ? 'default' : 'outline'}
              aria-pressed={active}
              disabled={disabled}
              // El espacio del chulo queda reservado a los lados: así la píldora mide lo
              // mismo marcada o no, y las demás no se corren. Bloqueada se sigue viendo
              // cuál estaba elegida.
              className={`relative rounded-full px-7 ${active ? 'disabled:bg-baq-blue-100 disabled:text-baq-blue-500' : ''}`}
              onClick={() =>
                onChange(
                  active
                    ? selected.filter((value) => value !== option.value)
                    : [...selected, option.value],
                )
              }
            >
              {active ? <Check aria-hidden="true" className="absolute left-2.5" /> : null}
              {option.label}
            </Button>
          );
        })}
      </div>
      {error ? (
        <p role="alert" className="text-[13px] text-danger-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
