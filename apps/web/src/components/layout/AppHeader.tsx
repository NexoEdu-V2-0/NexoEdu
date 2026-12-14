import { Menu } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type AppHeaderProps = {
  /** Nombre del colegio u organización; en el celular no cabe y se oculta. */
  institutionLabel: string;
  /** Sección en la que está la persona. */
  sectionLabel: string;
  /** Si el menú del celular está abierto. */
  menuOpen: boolean;
  /** Abre el menú del celular. */
  onOpenMobileMenu: () => void;
  /** Botones de la pantalla, alineados a la derecha. */
  actions?: ReactNode;
  /** Fuerza el diseño de celular en la vitrina (las clases `sm:`/`lg:` miran la ventana). */
  mobilePreview?: boolean;
};

/**
 * Cabecera de las páginas privadas: botón de menú (solo en celular), miga de pan
 * y acciones. Va encima del contenido, al lado del sidebar.
 */
export function AppHeader({
  institutionLabel,
  sectionLabel,
  menuOpen,
  onOpenMobileMenu,
  actions,
  mobilePreview = false,
}: AppHeaderProps) {
  return (
    <header
      className={cn(
        'sticky top-0 z-10 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border-subtle bg-white/95 px-4 backdrop-blur-xs',
        !mobilePreview && 'sm:px-8',
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          // Se ve pequeño, pero el `after` deja un área de toque de 44 px.
          className={cn(
            'relative -ml-1 size-9 text-baq-blue-600 after:absolute after:-inset-1 hover:bg-transparent aria-expanded:bg-transparent',
            !mobilePreview && 'lg:hidden',
          )}
          aria-label="Abrir menú"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          onClick={onOpenMobileMenu}
        >
          <Menu className="size-5" />
        </Button>
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span
            className={cn(
              'hidden truncate font-brand text-xs font-semibold tracking-wide text-baq-green-600 uppercase',
              !mobilePreview && 'sm:inline',
            )}
          >
            {institutionLabel}
          </span>
          <span
            className={cn('hidden text-border-strong', !mobilePreview && 'sm:inline')}
            aria-hidden="true"
          >
            /
          </span>
          <span className="truncate font-brand font-bold text-baq-blue-600">{sectionLabel}</span>
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2.5">{actions}</div>}
    </header>
  );
}
