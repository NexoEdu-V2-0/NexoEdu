import type { ReactNode } from 'react';
import { Card } from './card';

/** Propiedades del estado vacío. */
export interface EmptyStateProps {
  /** Título corto que explica que no hay datos. */
  title: string;
  /** Texto de apoyo con contexto o siguiente paso. */
  description?: string;
  /** Ícono opcional encima del título (por ejemplo uno de lucide-react). */
  icon?: ReactNode;
  /** Acción opcional (por ejemplo, un botón). */
  action?: ReactNode;
}

/**
 * Mensaje mostrado cuando una lista o vista no tiene datos para mostrar.
 * shadcn/ui no trae este componente, así que lo armamos sobre su `Card`.
 */
export function EmptyState({ title, description, icon, action }: EmptyStateProps) {
  return (
    <Card className="items-center gap-2 p-6 text-center sm:p-8">
      {icon ? (
        <span
          aria-hidden="true"
          className="mb-1 flex size-12 items-center justify-center rounded-full bg-baq-blue-50 text-baq-blue-500 [&_svg]:size-6"
        >
          {icon}
        </span>
      ) : null}
      <h3 className="font-brand text-[17px] font-semibold text-baq-blue-600">{title}</h3>
      {description ? (
        <p className="max-w-md text-[15px] leading-normal text-text-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </Card>
  );
}
