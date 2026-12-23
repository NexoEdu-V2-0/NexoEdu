import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';

/** Propiedades de {@link SegmentedControl}. */
export interface SegmentedControlProps<T extends string> {
  /** Qué se elige, para el lector de pantalla. */
  label: string;
  options: readonly { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** Grupo de botones pegados para elegir una sola opción (periodo, indicador, vista). */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('flex w-full gap-0.5 rounded-[10px] bg-baq-blue-100 p-1 sm:w-fit', className)}
    >
      {options.map((option) => (
        <Button
          key={option.value}
          variant="ghost"
          className="h-9 flex-1 rounded-md px-3 text-sm text-text-secondary aria-pressed:bg-white aria-pressed:text-baq-blue-600 aria-pressed:shadow-card"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}
