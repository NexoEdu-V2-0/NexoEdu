import type { ReactNode } from 'react';
import { Card } from './card';

/** Propiedades de la tarjeta informativa compacta. */
export interface InfoCardProps {
  /** Etiqueta pequeña (ej. "Código DANE"). */
  label: string;
  /** Valor principal. */
  value: string;
  /** Ícono opcional en un contenedor a la izquierda. */
  icon?: ReactNode;
  /** Clases de color para el contenedor del ícono (solo si hay ícono). */
  iconClassName?: string;
}

/**
 * Tarjeta compacta para metadatos institucionales: etiqueta y valor, con un
 * ícono opcional. El diseño base no lleva ícono; las pantallas que ya lo usan
 * lo conservan.
 */
export function InfoCard({ label, value, icon, iconClassName }: InfoCardProps) {
  return (
    <Card className="flex-row items-center gap-3.5 rounded-xl p-3.5">
      {icon ? (
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconClassName ?? ''}`}
        >
          {icon}
        </span>
      ) : null}
      <div className="min-w-0">
        <p className="text-xs font-semibold text-text-muted">{label}</p>
        <p className="truncate text-[15px] font-semibold text-baq-blue-600">{value}</p>
      </div>
    </Card>
  );
}
