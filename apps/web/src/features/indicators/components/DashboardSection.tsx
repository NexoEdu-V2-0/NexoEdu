import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** Propiedades de {@link DashboardSection}. */
export interface DashboardSectionProps {
  title: string;
  icon: LucideIcon;
  description?: ReactNode;
  /** Filtro, leyenda o enlace a la derecha del título (abajo en el celular). */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Sección de los tableros: tarjeta con un icono verde junto al título. */
export function DashboardSection({
  title,
  icon: Icon,
  description,
  action,
  children,
  className,
}: DashboardSectionProps) {
  return (
    <Card className={cn('min-w-0 gap-4 p-5 text-[15px] md:p-6', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2.5 font-brand text-xl font-semibold text-baq-blue-600">
            <Icon className="size-5 shrink-0 text-baq-green-600" aria-hidden="true" />
            {title}
          </h2>
          {description ? <p className="mt-1 text-sm text-text-secondary">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}
