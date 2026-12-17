import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Card } from './card';

/** Propiedades de {@link SectionCard}. */
export interface SectionCardProps {
  /** Título de la sección (h2). Sin título, la tarjeta solo agrupa (por ejemplo, la aceptación). */
  title?: string;
  /** Línea de apoyo bajo el título. */
  description?: ReactNode;
  /** Botón o acción a la derecha del título (abajo en el celular). */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Tarjeta blanca con título que agrupa una parte de una pantalla (por ejemplo
 * "Política de tratamiento de datos" o "Datos del acudiente").
 */
export function SectionCard({ title, description, action, children, className }: SectionCardProps) {
  return (
    <Card className={cn('gap-4 p-5 text-[15px]', className)}>
      {title ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-[1_1_240px]">
            <h2 className="font-brand text-xl font-semibold text-baq-blue-600">{title}</h2>
            {description ? (
              <p className="mt-1 leading-normal text-text-secondary">{description}</p>
            ) : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </Card>
  );
}
