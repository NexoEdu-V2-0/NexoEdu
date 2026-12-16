import { School } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink } from 'react-router';
import { AccountCard, AccountIsland } from '@/components/layout/AccountMenu';
import { navItemsByRole } from '@/components/layout/nav-items';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { SessionUser } from '@nexoedu/shared';

/** Datos que comparten el sidebar de escritorio y el menú del celular. */
export type SidebarContentProps = {
  /** Usuario en sesión (define navegación por rol). */
  user: SessionUser;
  /** Cierra sesión. */
  onLogout: () => void;
  /** Logo completo de NexoEdu sobre fondo oscuro. */
  nexoLogo?: string;
  /** Isotipo de NexoEdu sobre fondo oscuro. Se usa cuando está colapsado. */
  nexoIsotipo?: string;
  /** Nombre de la organización para el cobranding. */
  organizationName?: string;
  /** Logo de la organización sobre fondo oscuro. `null` pinta un ícono genérico de colegio. */
  organizationIsotipo?: string | null;
  /** Línea bajo el nombre de la organización. */
  organizationSubtitle?: string;
  /** Nombre de la persona para la cuenta; si no llega, se muestra el correo. */
  displayName?: string | null;
};

type Props = SidebarContentProps & {
  /** Muestra solo isotipos e iconos. */
  collapsed?: boolean;
  /** Se llama al pulsar los isotipos cuando está colapsado. */
  onExpand?: () => void;
  /** Se llama al elegir una entrada del menú. */
  onNavigate?: () => void;
  /** Botón de la esquina de la marca (contraer o cerrar). */
  cornerAction?: ReactNode;
  /**
   * Orden de las piezas. Escritorio: marca · entidad · navegación · tarjeta de la
   * cuenta. Celular: marca · isla de la cuenta · navegación · entidad abajo.
   */
  variant?: 'desktop' | 'mobile';
};

/**
 * Marca, navegación y cuenta del menú lateral. No decide cómo se muestra: eso lo
 * hacen `AppSidebar` (escritorio) y `MobileSidebar` (celular).
 */
export function SidebarContent({
  user,
  onLogout,
  nexoLogo = '/nexoedu-logo-negative-nobg.svg',
  nexoIsotipo = '/nexoedu-isotipo-negative-nobg.svg',
  organizationName = 'Alcaldía de Barranquilla',
  organizationIsotipo = '/branding/alcaldia/alcaldia-isotipo-negative.svg',
  organizationSubtitle = 'Secretaría de Educación',
  displayName,
  collapsed = false,
  onExpand,
  onNavigate,
  cornerAction,
  variant = 'desktop',
}: Props) {
  const items = navItemsByRole[user.role];
  const isMobile = variant === 'mobile';

  const entityCard = (
    <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-baq-blue-700/80 px-3 py-2.5">
      <OrganizationMark src={organizationIsotipo} alt={organizationName} />
      <div className="min-w-0 leading-tight">
        <p className="line-clamp-2 font-brand text-[10px] font-bold tracking-wider text-white uppercase">
          {organizationName}
        </p>
        <p className="truncate text-[10px] font-semibold text-baq-green-300 uppercase">
          {organizationSubtitle}
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Zona de marca: logo de NexoEdu al expandirse; isotipos al colapsarse. */}
      <div
        className={cn(
          'relative',
          isMobile ? 'px-3 pt-3' : 'border-b border-white/10 p-5',
          collapsed && 'px-4',
        )}
      >
        {collapsed ? (
          <Button
            variant="ghost"
            onClick={onExpand}
            data-sidebar-toggle
            className="flex h-auto w-full flex-col items-center gap-4 rounded-xl px-0 py-1 hover:bg-white/5"
            title="Expandir menú"
            aria-label="Expandir menú"
          >
            <img src={nexoIsotipo} alt="Isotipo NexoEdu" className="h-11 w-11 shrink-0" />
            <OrganizationMark src={organizationIsotipo} alt={`Isotipo ${organizationName}`} />
          </Button>
        ) : (
          <div className="min-w-0 text-left">
            <div className={cn(isMobile && 'flex h-11 items-center pr-12')}>
              <img
                src={nexoLogo}
                alt="NexoEdu"
                className={cn('w-auto max-w-50', isMobile ? 'h-9' : 'h-11')}
              />
            </div>
            {/* En escritorio la entidad va bajo el logo; en el celular, la isla de la cuenta. */}
            <div className={isMobile ? 'mt-2' : 'mt-4'}>
              {isMobile ? (
                <AccountIsland
                  user={user}
                  displayName={displayName}
                  onLogout={onLogout}
                  onNavigate={onNavigate}
                />
              ) : (
                entityCard
              )}
            </div>
          </div>
        )}

        {cornerAction}
      </div>

      {/* Navegación. El estudiante no tiene: su "Mi perfil" va en el menú de la cuenta. */}
      {items.length === 0 ? (
        <div className="grow" />
      ) : (
        <nav className="grow space-y-1.5 px-3 py-4" aria-label="Menú principal">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.href}
                to={item.href}
                onClick={onNavigate}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    'group relative flex min-h-11 w-full items-center rounded-xl py-2.5 text-[15px] transition-colors',
                    collapsed ? 'justify-center px-0' : 'gap-3 px-3.5',
                    isActive
                      ? 'bg-white/10 font-semibold text-white'
                      : 'font-medium text-baq-blue-100 hover:bg-white/5 hover:text-white',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cn(
                        'absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-baq-green-400',
                        !isActive && 'hidden',
                      )}
                    />
                    <Icon
                      className={cn(
                        'h-5 w-5 shrink-0',
                        isActive
                          ? 'text-baq-green-400'
                          : 'text-baq-blue-300 group-hover:text-white',
                      )}
                    />
                    {/* Colapsado se oculta a la vista, pero el enlace conserva su nombre. */}
                    <span className={collapsed ? 'sr-only' : 'truncate'}>{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      )}

      {/* Pie: la tarjeta de la cuenta en escritorio; la entidad en el celular. */}
      <div className={cn('border-t border-white/10', isMobile ? 'px-4 py-3' : 'p-4')}>
        {isMobile ? (
          entityCard
        ) : (
          <AccountCard
            user={user}
            displayName={displayName}
            onLogout={onLogout}
            collapsed={collapsed}
          />
        )}
      </div>
    </>
  );
}

/** Logo de la organización; sin logo, un ícono genérico (nunca el de otra entidad). */
function OrganizationMark({ src, alt }: { src: string | null; alt: string }) {
  if (src) return <img src={src} alt={alt} className="h-10 w-10 shrink-0" />;
  return (
    <span
      role="img"
      aria-label={alt}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10"
    >
      <School className="h-6 w-6" aria-hidden="true" />
    </span>
  );
}
