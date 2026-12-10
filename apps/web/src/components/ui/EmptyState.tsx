import type { ReactNode } from 'react';

/** Propiedades del estado vacío. */
export interface EmptyStateProps {
  /** Título corto que explica que no hay datos. */
  title: string;
  /** Texto de apoyo con contexto o siguiente paso. */
  description?: string;
  /** Acción opcional (por ejemplo, un botón). */
  action?: ReactNode;
}

/**
 * Mensaje mostrado cuando una lista o vista no tiene datos para mostrar.
 */
export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="card flex flex-col items-center gap-2 p-6 text-center sm:p-8">
      <p className="font-brand text-base font-semibold text-baq-blue-600">{title}</p>
      {description ? <p className="max-w-md text-sm text-text-secondary">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
