import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Tarjeta de una lista (colegios, estudiantes). Es un `<li>`: va dentro de
 * {@link ListCardGrid}. Con `fullRow` ocupa todo el ancho de la cuadrícula (por
 * ejemplo, el título de un grupo).
 */
export function ListCard({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <li
      className={cn(
        'flex min-w-0 flex-col gap-3 rounded-2xl border border-border-subtle bg-white p-5',
        className,
      )}
    >
      {children}
    </li>
  );
}

/** Cuadrícula de tarjetas: 1 columna en celular, 2 en tablet y 3 en escritorio. */
export function ListCardGrid({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul
      aria-label={label}
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4"
    >
      {children}
    </ul>
  );
}

/** Título de grupo que ocupa toda la fila de la cuadrícula (por ejemplo, «Egresados»). */
export function ListCardGroupTitle({ children }: { children: ReactNode }) {
  return (
    <li className="col-span-full px-0.5 pt-2">
      <h3 className="font-brand text-[13px] font-bold tracking-wider text-text-secondary uppercase">
        {children}
      </h3>
    </li>
  );
}

/** Línea de una tarjeta: un icono pequeño y su texto. */
export function ListCardRow({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-sm text-text-secondary">
      <span aria-hidden="true" className="inline-flex shrink-0 text-text-muted [&_svg]:size-4">
        {icon}
      </span>
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </div>
  );
}

/** Raya fina que separa los datos principales de los secundarios. */
export function ListCardDivider() {
  return <div aria-hidden="true" className="mt-auto h-px bg-border-subtle" />;
}
