import { CircleAlert, CircleCheck, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Propiedades de {@link StatusIcon}. */
export interface StatusIconProps {
  /** `success` (verde, con check) o `warning` (amarillo, con alerta). */
  tone: 'success' | 'warning';
  className?: string;
}

const TONES: Record<StatusIconProps['tone'], { box: string; Icon: LucideIcon }> = {
  success: { box: 'bg-baq-green-100 text-baq-green-700', Icon: CircleCheck },
  warning: { box: 'bg-baq-yellow-200 text-baq-yellow-800', Icon: CircleAlert },
};

/**
 * Círculo grande con ícono que encabeza las pantallas de resultado (cuenta
 * activada, enlace no válido). Es decorativo: el título dice lo mismo.
 */
export function StatusIcon({ tone, className }: StatusIconProps) {
  const { box, Icon } = TONES[tone];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-14 items-center justify-center self-center rounded-full',
        box,
        className,
      )}
    >
      <Icon className="size-7" />
    </span>
  );
}
