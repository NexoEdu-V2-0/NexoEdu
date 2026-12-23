import type { SessionUser } from '@nexoedu/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { MobileSidebar } from '@/components/layout/MobileSidebar';
import type { BreadcrumbItem } from '@/components/layout/nav-items';
import { cn } from '@/lib/utils';

type AppShellProps = {
  /** Usuario en sesión (define navegación por rol). */
  user: SessionUser;
  /** Cierra sesión. */
  onLogout: () => void;
  /** Nombre del colegio u organización: va en la cabecera y en el menú. */
  institutionLabel: string;
  /** Logo para el menú; `null` si el colegio no tiene. Por defecto, el de la Alcaldía. */
  organizationIsotipo?: string | null;
  /** Línea bajo el nombre en el menú. */
  organizationSubtitle?: string;
  /** Migas de pan de la cabecera. */
  breadcrumbs: BreadcrumbItem[];
  /** Botones de la pantalla, a la derecha de la cabecera. */
  actions?: ReactNode;
  /** Aviso fijo encima de la cabecera (modo soporte). */
  banner?: ReactNode;
  /** Modo vitrina: lo dibuja dentro de un marco, como escritorio o como celular. */
  preview?: 'desktop' | 'mobile';
  /** Clases del marco en la vitrina. */
  className?: string;
  /** Contenido de la página. */
  children: ReactNode;
};

/**
 * Layout de la aplicación: sidebar, cabecera y contenido. Guarda por su cuenta si
 * el sidebar está colapsado y si el menú del celular está abierto.
 */
export function AppShell({
  user,
  onLogout,
  institutionLabel,
  organizationIsotipo,
  organizationSubtitle,
  breadcrumbs,
  actions,
  banner,
  preview,
  className,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const isMobilePreview = preview === 'mobile';
  // La vitrina ya está dentro de un <main>, así que ahí no se repite.
  const Content = preview ? 'div' : 'main';

  // Si la ventana crece (p. ej. al girar una tableta) con el menú abierto, se
  // cierra: en escritorio ya está el sidebar y el panel dejaría la página bloqueada.
  useEffect(() => {
    const desktop = window.matchMedia?.('(min-width: 1024px)');
    if (preview || !desktop) return;
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileOpen(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [preview]);

  return (
    <div
      ref={frameRef}
      className={cn(
        'flex bg-background',
        preview ? 'relative h-160 overflow-hidden' : 'min-h-dvh',
        className,
      )}
      role={preview ? 'group' : undefined}
      aria-label={preview && `Vista de ${isMobilePreview ? 'celular' : 'escritorio'}`}
    >
      {!preview && (
        <a
          href="#contenido"
          className="sr-only rounded-lg bg-white px-4 py-2 font-semibold text-baq-blue-600 shadow-md focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
        >
          Saltar al contenido
        </a>
      )}

      {!isMobilePreview && (
        <AppSidebar
          preview={preview === 'desktop'}
          user={user}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((value) => !value)}
          onLogout={onLogout}
          organizationName={institutionLabel}
          organizationIsotipo={organizationIsotipo}
          organizationSubtitle={organizationSubtitle}
        />
      )}

      <MobileSidebar
        container={isMobilePreview ? frameRef : undefined}
        open={mobileOpen}
        onOpenChange={setMobileOpen}
        user={user}
        onLogout={onLogout}
        organizationName={institutionLabel}
        organizationIsotipo={organizationIsotipo}
        organizationSubtitle={organizationSubtitle}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Se quedan juntos arriba: el aviso y su tiempo siempre a la vista. */}
        <div className="sticky top-0 z-10">
          {banner}
          <AppHeader
            mobilePreview={isMobilePreview}
            breadcrumbs={breadcrumbs}
            menuOpen={mobileOpen}
            onOpenMobileMenu={() => setMobileOpen(true)}
            actions={actions}
          />
        </div>
        <Content
          id={preview ? undefined : 'contenido'}
          tabIndex={preview ? undefined : -1}
          // Solo recibe foco desde "Saltar al contenido"; no necesita contorno.
          className={cn('min-w-0 flex-1 p-4 outline-none md:p-6', preview && 'overflow-y-auto')}
        >
          {children}
        </Content>
      </div>
    </div>
  );
}
