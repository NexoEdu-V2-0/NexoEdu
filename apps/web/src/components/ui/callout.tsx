import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Tono del aviso: cambia color e ícono. */
export type CalloutTone = 'info' | 'success' | 'warning' | 'danger';

/** Propiedades de {@link Callout}. */
export interface CalloutProps {
  tone: CalloutTone;
  /** Frase en negrita al inicio (por ejemplo "No fue posible activar la cuenta."). */
  title?: string;
  children?: ReactNode;
  className?: string;
}

const TONES: Record<CalloutTone, { box: string; icon: string; Icon: LucideIcon }> = {
  info: {
    box: 'border-baq-blue-100 bg-baq-blue-50 text-baq-blue-600',
    icon: 'text-baq-blue-500',
    Icon: Info,
  },
  success: {
    box: 'border-baq-green-200 bg-baq-green-50 text-baq-green-800',
    icon: 'text-baq-green-700',
    Icon: CircleCheck,
  },
  warning: {
    box: 'border-baq-yellow-500 bg-baq-yellow-100 text-baq-yellow-800',
    icon: 'text-baq-yellow-700',
    Icon: TriangleAlert,
  },
  danger: {
    box: 'border-danger-200 bg-danger-50 text-danger-700',
    icon: 'text-danger-700',
    Icon: CircleAlert,
  },
};

/**
 * Aviso con ícono de las pantallas de cuenta y consentimiento (callout azul,
 * verde, amarillo o rojo del diseño). Los errores se anuncian con
 * `role="alert"` para que el lector de pantalla los lea apenas salen; los
 * demás son notas (`role="note"`).
 *
 * @param props Tono, título opcional y contenido.
 */
export function Callout({ tone, title, children, className }: CalloutProps) {
  const { box, icon, Icon } = TONES[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'note'}
      className={cn(
        'flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-left text-sm leading-normal',
        box,
        className,
      )}
    >
      <Icon className={cn('mt-0.5 size-[18px] shrink-0', icon)} aria-hidden="true" />
      <div>
        {title ? <strong className="font-semibold">{title}</strong> : null}
        {title && children ? ' ' : null}
        {children}
      </div>
    </div>
  );
}
