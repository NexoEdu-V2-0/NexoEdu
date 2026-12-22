import { Menu } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { BreadcrumbItem } from '@/components/layout/nav-items';
import { BrandStripe } from '@/components/ui/brand-stripe';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type AppHeaderProps = {
  /** Migas de pan: institución / sección / entidad. */
  breadcrumbs: BreadcrumbItem[];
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
 * La franja de marca vive aquí para que sea parte del header (azul en desktop,
 * roja en mobile sobre fondo azul).
 */
export function AppHeader({
  breadcrumbs,
  menuOpen,
  onOpenMobileMenu,
  actions,
  mobilePreview = false,
}: AppHeaderProps) {
  const current = breadcrumbs[breadcrumbs.length - 1]?.label ?? 'Gestión Escolar';

  return (
    <header
      className={cn(
        'sticky top-0 z-10 flex h-16 shrink-0 items-center justify-between gap-3 bg-baq-blue-600 px-4 text-white',
        !mobilePreview && 'sm:px-8 lg:h-14 lg:bg-white/95 lg:text-baq-blue-600 lg:backdrop-blur-xs',
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          // Se ve pequeño, pero el `after` deja un área de toque de 44 px.
          className={cn(
            'relative -ml-1 size-9 text-white after:absolute after:-inset-1 hover:bg-white/10 hover:text-white focus-visible:border-baq-green-300 focus-visible:ring-baq-green-300 aria-expanded:bg-white/10 aria-expanded:text-white',
            !mobilePreview && 'lg:hidden',
          )}
          aria-label="Abrir menú"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          onClick={onOpenMobileMenu}
        >
          <Menu className="size-5" />
        </Button>

        {/* Celular: solo la sección actual. Escritorio: miga completa navegable. */}
        <p
          className={cn(
            'truncate font-brand text-[17px] font-bold leading-tight',
            !mobilePreview && 'lg:hidden',
          )}
        >
          {current}
        </p>
        <nav
          aria-label="Ruta"
          className={cn(
            'hidden min-w-0 items-center gap-2 leading-tight',
            !mobilePreview && 'lg:flex',
          )}
        >
          <ol className="flex min-w-0 items-center gap-2">
            {breadcrumbs.map((item, index) => {
              const isLast = index === breadcrumbs.length - 1;
              const isRoot = index === 0;
              return (
                <li key={`${item.label}-${index}`} className="flex min-w-0 items-center gap-2">
                  {index > 0 ? (
                    <span className="text-border-strong" aria-hidden="true">
                      /
                    </span>
                  ) : null}
                  {item.to && !isLast ? (
                    <Link
                      to={item.to}
                      className={cn(
                        'truncate rounded-sm font-brand text-[15px] outline-none transition-colors hover:text-baq-blue-600 focus-visible:ring-3 focus-visible:ring-ring/50',
                        isRoot
                          ? 'text-xs font-semibold tracking-[0.05em] text-baq-green-600 uppercase hover:text-baq-green-700'
                          : 'font-medium text-text-muted',
                      )}
                    >
                      {item.label}
                    </Link>
                  ) : (
                    <span
                      aria-current={isLast ? 'page' : undefined}
                      className={cn(
                        'truncate font-brand',
                        isRoot
                          ? 'text-xs font-semibold tracking-[0.05em] text-baq-green-600 uppercase'
                          : isLast
                            ? 'text-[15px] font-bold text-baq-blue-600'
                            : 'text-[15px] font-medium text-text-muted',
                      )}
                    >
                      {item.label}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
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

      <BrandStripe
        variant="red"
        className={cn('absolute inset-x-0 bottom-0', !mobilePreview && 'lg:hidden')}
      />
      <BrandStripe
        className={cn('absolute inset-x-0 bottom-0 hidden', !mobilePreview && 'lg:flex')}
      />
    </header>
  );
}
