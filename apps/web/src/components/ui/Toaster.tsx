import type { ComponentProps } from 'react';
import { Toaster as Sonner } from 'sonner';

/** Propiedades del contenedor de notificaciones toast. */
export type ToasterProps = ComponentProps<typeof Sonner>;

/**
 * Contenedor de notificaciones tipo toast (patrón shadcn/ui con Sonner).
 * Se monta una vez en la app para mostrar mensajes con `toast()`.
 */
export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="top-right"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast: 'border-border-subtle font-[family-name:var(--font-sans)]',
          title: 'font-[family-name:var(--font-display)] text-text-primary',
          description: 'text-text-secondary',
          closeButton: 'border-border-subtle bg-white text-text-secondary',
        },
      }}
      {...props}
    />
  );
}
