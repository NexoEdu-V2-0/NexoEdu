import type { ReactNode } from 'react';
import { Card } from './card';

/** Propiedades de la tarjeta informativa compacta. */
export interface InfoCardProps {
  /** Etiqueta pequeña (ej. "Código DANE"). */
  label: string;
  /** Valor principal. */
  value: string;
  /** Ícono mostrado en el contenedor izquierdo. */
  icon: ReactNode;
  /** Clases de color para el contenedor del ícono. */
  iconClassName: string;
}

/**
 * Tarjeta compacta para metadatos institucionales (ícono + etiqueta + valor).
 */
export function InfoCard({ label, value, icon, iconClassName }: InfoCardProps) {
  return (
    <Card className="flex-row items-center gap-3.5 p-4">
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconClassName}`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">{label}</p>
        <p className="truncate text-base font-bold text-baq-blue-600">{value}</p>
      </div>
    </Card>
  );
}
