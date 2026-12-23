import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';

/** Propiedades de {@link StatCard}. */
export interface StatCardProps {
  label: string;
  /** Cifra ya formateada. */
  value: string;
  /** Línea que aclara qué se cuenta. */
  hint: string;
  icon: LucideIcon;
  /** Barra de apoyo bajo la cifra. */
  children?: ReactNode;
}

/** Tarjeta de una cifra de los tableros. */
export function StatCard({ label, value, hint, icon: Icon, children }: StatCardProps) {
  return (
    <Card className="gap-1.5 px-5 py-4.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-sans text-sm font-semibold tracking-normal text-text-secondary">
          {label}
        </h2>
        <span
          aria-hidden="true"
          className="flex size-8 items-center justify-center rounded-[10px] bg-baq-blue-50 text-baq-blue-600"
        >
          <Icon className="size-4.5" />
        </span>
      </div>
      <p className="font-brand text-[32px] leading-tight font-semibold text-baq-blue-600">
        {value}
      </p>
      <p className="text-sm text-text-secondary">{hint}</p>
      {children ? <div className="mt-1.5">{children}</div> : null}
    </Card>
  );
}
