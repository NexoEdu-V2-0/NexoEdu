import { useEffect, useId, type ReactNode } from 'react';
import { Button } from './Button';

/** Propiedades del modal. */
export interface DialogProps {
  /** Controla si el modal está visible. */
  open: boolean;
  /** Título mostrado en la cabecera. */
  title: string;
  /** Descripción corta opcional. */
  description?: string;
  /** Contenido del modal. */
  children: ReactNode;
  /** Se ejecuta al cerrar (botón, fondo o Escape). */
  onClose: () => void;
}

/**
 * Modal sencillo para confirmaciones o formularios cortos.
 * Cierra con Escape, al hacer clic fuera y con el botón "Cerrar".
 */
export function Dialog({ open, title, description, children, onClose }: DialogProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        className="absolute inset-0 bg-baq-blue-900/50"
        aria-label="Cerrar modal"
        onClick={onClose}
      />
      <div className="card relative z-10 max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold text-baq-blue-600">
              {title}
            </h2>
            {description ? <p className="mt-1 text-sm text-text-secondary">{description}</p> : null}
          </div>
          <Button
            variant="ghost"
            className="h-9 w-9 shrink-0 p-0"
            onClick={onClose}
            aria-label="Cerrar"
          >
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </Button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
