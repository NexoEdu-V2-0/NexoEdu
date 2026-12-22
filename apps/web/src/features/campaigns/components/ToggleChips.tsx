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
}

/** Grupo de píldoras para elegir varias opciones (grados, estados, localidades). */
export function ToggleChips<T extends string | number>({
  label,
  options,
  selected,
  onChange,
  disabled,
  error,
}: ToggleChipsProps<T>) {
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-1.5">
      <span id={labelId} className="font-medium">
        {label}
      </span>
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
              // Bloqueada se sigue viendo cuál estaba elegida.
              className={`min-w-11 rounded-full px-3.5 ${active ? 'disabled:bg-baq-blue-100 disabled:text-baq-blue-500' : ''}`}
              onClick={() =>
                onChange(
                  active
                    ? selected.filter((value) => value !== option.value)
                    : [...selected, option.value],
                )
              }
            >
              {active ? <Check aria-hidden="true" /> : null}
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
