import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

/** Propiedades de {@link FilterSelect}. */
export interface FilterSelectProps {
  /** Nombre del filtro para el lector de pantalla. */
  label: string;
  /** Texto de la opción sin filtro. */
  all: string;
  value: string;
  options: { value: string; label: string }[];
  /** Cambia el filtro; vacío lo quita. */
  onChange: (value: string) => void;
  className?: string;
}

/** Filtro de una sola opción del tablero distrital (localidad, campaña). */
export function FilterSelect({
  label,
  all,
  value,
  options,
  onChange,
  className,
}: FilterSelectProps) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next ?? '')}>
      <SelectTrigger
        aria-label={label}
        className={cn('w-full data-[size=default]:h-11 sm:w-60', className)}
      >
        <SelectValue>{options.find((option) => option.value === value)?.label ?? all}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="">{all}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
