import { Menu } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type AppHeaderProps = {
  /** Nombre del colegio u organización; solo se ve en escritorio. */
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
 *
 * En el celular es azul, porque allí no se ve el sidebar y la pantalla quedaba toda blanca.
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
        'sticky top-0 z-10 flex h-16 shrink-0 items-center justify-between gap-3 bg-baq-blue-600 px-4 text-white',
        !mobilePreview &&
          'sm:px-8 lg:border-b lg:border-border-subtle lg:bg-white/95 lg:text-baq-blue-600 lg:backdrop-blur-xs',
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          // Se ve pequeño, pero el `after` deja un área de toque de 44 px.
          className={cn(
            'relative -ml-1 size-9 text-white after:absolute after:-inset-1 hover:bg-transparent hover:text-white focus-visible:border-baq-green-300 focus-visible:ring-baq-green-300 aria-expanded:bg-transparent aria-expanded:text-white',
            !mobilePreview && 'lg:hidden',
          )}
          aria-label="Abrir menú"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          onClick={onOpenMobileMenu}
        >
          <Menu className="size-5" />
        </Button>
        {/* Celular: solo el título de la sección. Escritorio: colegio en verde / sección. */}
        <div className="flex min-w-0 items-center gap-2 leading-tight">
          <span
            className={cn(
              'hidden truncate font-brand text-xs font-semibold tracking-[0.05em] text-baq-green-600 uppercase',
              !mobilePreview && 'lg:inline',
            )}
          >
            {institutionLabel}
          </span>
          <span
            className={cn('hidden text-border-strong', !mobilePreview && 'lg:inline')}
            aria-hidden="true"
          >
            /
          </span>
          <span
            className={cn(
              'truncate font-brand text-[17px] font-bold',
              !mobilePreview && 'lg:text-[15px]',
            )}
          >
            {sectionLabel}
          </span>
        </div>
      </div>
      {/*
        Espacio reservado para acciones rápidas. Hoy solo está en el backlog la
        campana de notificaciones (HU-50F); en el celular son íconos de 40 px.
      */}
      <div
        role="toolbar"
        aria-label="Acciones rápidas"
        className="flex shrink-0 items-center gap-2"
      >
        {actions}
      </div>
    </header>
  );
}
