import type { FreshnessLight } from '@nexoedu/shared';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { FreshnessChip } from './freshness-chip';

/** Círculo verde con un chulo que se dibujan solos. Es adorno: el texto de al lado lo dice. */
export function SuccessCheck({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 52 52"
      aria-hidden="true"
      className={cn('shrink-0 fill-none stroke-baq-green-600', className)}
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* pathLength deja la animación igual sin importar el tamaño del trazo. */}
      <circle className="success-circle" cx="26" cy="26" r="23" pathLength="100" />
      <path className="success-mark" d="M15 27l7.5 7.5L38 19" pathLength="100" />
    </svg>
  );
}

/** Propiedades de {@link SuccessConfirmation}. */
export interface SuccessConfirmationProps {
  /** Saludo principal, por ejemplo "¡Listo, Ana!". */
  title: ReactNode;
  /** Qué quedó hecho. */
  children: ReactNode;
  /**
   * Vigencia antes y después, tal como la dio la API. Solo se pasa si los datos de
   * verdad quedaron actualizados.
   */
  freshness?: { before: FreshnessLight; after: FreshnessLight };
  onClose: () => void;
}

/**
 * Confirmación animada de que la acción salió bien. No frena: el botón se puede
 * usar desde el primer momento, sin esperar a que termine el dibujo.
 */
export function SuccessConfirmation({
  title,
  children,
  freshness,
  onClose,
}: SuccessConfirmationProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const messageId = useId();

  // El formulario desaparece y el foco se perdería: al traerlo aquí, el lector de
  // pantalla anuncia el resultado una sola vez.
  useEffect(() => ref.current?.focus(), []);

  const changed = freshness && freshness.before !== freshness.after;

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div
        ref={ref}
        tabIndex={-1}
        role="group"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        className="flex flex-col items-center gap-3 outline-none"
      >
        <SuccessCheck className="size-18" />
        <div id={titleId} className="font-brand text-2xl font-semibold text-baq-blue-600">
          {title}
        </div>
        <div id={messageId} className="flex flex-col items-center gap-3 text-text-secondary">
          <p>{children}</p>
          {freshness ? (
            // Las dos etiquetas ocupan la misma celda: una sale y la otra entra.
            <span className="grid justify-items-center *:col-start-1 *:row-start-1">
              {changed ? (
                <span aria-hidden="true" className="freshness-before">
                  <FreshnessChip status={freshness.before} />
                </span>
              ) : null}
              <span className={changed ? 'freshness-after' : undefined}>
                <FreshnessChip status={freshness.after} />
              </span>
            </span>
          ) : null}
        </div>
      </div>
      <Button variant="accent" size="lg" className="mt-2 w-full sm:w-40" onClick={onClose}>
        Cerrar
      </Button>
    </div>
  );
}
