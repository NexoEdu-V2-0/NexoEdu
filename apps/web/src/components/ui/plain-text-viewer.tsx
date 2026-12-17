import { cn } from '@/lib/utils';

/** Propiedades de {@link PlainTextViewer}. */
export interface PlainTextViewerProps {
  /** Texto plano; los saltos de línea se respetan. */
  text: string;
  /** Nombre del bloque para el lector de pantalla (por ejemplo, "Texto de la política"). */
  label: string;
  className?: string;
}

/**
 * Muestra un texto largo escrito por una persona (la política de datos) con
 * su propio scroll. Siempre como texto, nunca como HTML (guia-frontend.md §4.5):
 * React escapa el contenido y `whitespace-pre-line` respeta los saltos de línea.
 *
 * Es enfocable con el teclado para poder bajar con las flechas.
 */
export function PlainTextViewer({ text, label, className }: PlainTextViewerProps) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={cn(
        'max-h-75 overflow-auto rounded-xl border border-border bg-bg-canvas p-4 text-[15px] leading-relaxed whitespace-pre-line outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        className,
      )}
    >
      {text}
    </div>
  );
}
