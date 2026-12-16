import { cn } from '@/lib/utils';

/** Propiedades de la franja de marca. */
export interface BrandStripeProps {
  /**
   * Color del primer tercio. `blue` es el normal; `red` va sobre o junto a
   * fondos azules (por ejemplo, bajo la cabecera azul del celular), donde el
   * tercio azul no se distinguiría.
   */
  variant?: 'blue' | 'red';
  /** Grosor en píxeles (6 por defecto). */
  thickness?: number;
  /** Clases extra opcionales (por ejemplo, para posicionarla). */
  className?: string;
}

/**
 * Franja tricolor institucional de Barranquilla (azul o rojo, amarillo, verde).
 * Ocupa el ancho de su contenedor. Se usa arriba de layouts y bandas de título.
 */
export function BrandStripe({ variant = 'blue', thickness = 6, className }: BrandStripeProps) {
  return (
    <div
      className={cn('tricolor-bar', className)}
      // El grosor es un número libre (2 a 24 px en el diseño), así que va en línea.
      style={{ height: thickness }}
      aria-hidden="true"
      data-variant={variant}
    >
      <span className={cn('flex-1', variant === 'red' ? 'bg-status-danger' : 'bg-baq-blue-600')} />
      <span className="flex-1 bg-baq-yellow-400" />
      <span className="flex-1 bg-baq-green-500" />
    </div>
  );
}
