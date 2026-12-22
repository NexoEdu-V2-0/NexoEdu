import { cn } from '@/lib/utils';
import type { FreshnessLight } from '@nexoedu/shared';

/** Propiedades del indicador de vigencia. */
export interface FreshnessChipProps {
  /** Estado de vigencia del dato. */
  status: FreshnessLight;
  /** Clases extra opcionales. */
  className?: string;
}

const config: Record<FreshnessLight, { label: string; dot: string; classes: string }> = {
  GREEN: {
    label: 'Actualizado',
    dot: 'bg-baq-green-500',
    classes: 'bg-baq-green-50 text-baq-green-700 border-baq-green-100',
  },
  YELLOW: {
    label: 'Por actualizar',
    // El punto va en el amarillo 500: más claro que el 600 y con mejor contraste que el 400 sobre el fondo claro.
    dot: 'bg-baq-yellow-500',
    classes: 'bg-baq-yellow-50 text-baq-yellow-800 border-baq-yellow-200',
  },
  RED: {
    label: 'Desactualizado',
    dot: 'bg-status-danger',
    classes: 'bg-danger-50 text-danger-700 border-danger-200',
  },
};

/**
 * Muestra el estado de vigencia de un dato de contacto.
 * Usa texto y color para que no dependa solo del color (accesibilidad).
 */
export function FreshnessChip({ status, className }: FreshnessChipProps) {
  const { label, dot, classes } = config[status];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[13px] font-medium',
        classes,
        className,
      )}
      aria-label={`Vigencia: ${label}`}
    >
      <span className={cn('h-2 w-2 rounded-full', dot)} aria-hidden="true" />
      {label}
    </span>
  );
}
