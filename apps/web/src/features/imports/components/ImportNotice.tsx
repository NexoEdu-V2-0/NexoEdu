import { CircleAlert, CircleCheck, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Propiedades del aviso. */
export interface ImportNoticeProps {
  /** `danger` para errores, `success` para buenas noticias, `warning` para advertencias. */
  tone: 'danger' | 'success' | 'warning';
  /** Frase principal en negrita; opcional en las advertencias de un solo párrafo. */
  title?: string;
  children: ReactNode;
}

const TONES = {
  danger: {
    box: 'border-danger-200 bg-danger-50 text-danger-700',
    icon: CircleAlert,
  },
  success: {
    box: 'border-baq-green-100 bg-baq-green-50 text-baq-green-700',
    icon: CircleCheck,
  },
  warning: {
    box: 'border-baq-yellow-500 bg-baq-yellow-100 text-baq-yellow-800',
    icon: TriangleAlert,
  },
} as const;

/**
 * Caja de aviso con ícono, como las del diseño de la carga. Los errores se
 * anuncian con `role="alert"`; lo demás, con `role="status"`.
 */
export function ImportNotice({ tone, title, children }: ImportNoticeProps) {
  const { box, icon: Icon } = TONES[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-xl border px-4 py-3.5', box)}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="leading-normal">
        {title ? <p className="font-bold">{title}</p> : null}
        <div className={title ? 'mt-1' : undefined}>{children}</div>
      </div>
    </div>
  );
}
