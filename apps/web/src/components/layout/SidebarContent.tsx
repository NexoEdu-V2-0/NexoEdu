import { LogOut } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink } from 'react-router';
import { Button } from '@/components/ui/button';
import { navItemsByRole } from '@/components/layout/nav-items';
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
  /** Isotipo de la organización sobre fondo oscuro. */
  organizationIsotipo?: string;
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
};

/**
 * Marca, navegación y perfil del menú lateral. No decide cómo se muestra: eso lo
 * hacen `AppSidebar` (escritorio) y `MobileSidebar` (celular).
 */
export function SidebarContent({
  user,
  onLogout,
  nexoLogo = '/nexoedu-logo-negative-nobg.svg',
  nexoIsotipo = '/nexoedu-isotipo-negative-nobg.svg',
  organizationName = 'Alcaldía de Barranquilla',
  organizationIsotipo = '/branding/alcaldia/alcaldia-isotipo-negative.svg',
  collapsed = false,
  onExpand,
  onNavigate,
  cornerAction,
}: Props) {
  const items = navItemsByRole[user.role];

  return (
    <>
      {/* Zona de marca: logo de NexoEdu al expandirse; isotipos al colapsarse. */}
      <div className={cn('relative border-b border-white/10 p-5', collapsed && 'px-4')}>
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
            <img
              src={organizationIsotipo}
              alt={`Isotipo ${organizationName}`}
              className="h-10 w-10 shrink-0"
            />
          </Button>
        ) : (
          <div className="min-w-0 text-left">
            <img src={nexoLogo} alt="NexoEdu" className="h-11 w-auto max-w-50" />

            {/* Cobranding de la organización: isotipo + texto. */}
            <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-white/10 bg-baq-blue-700/80 px-3 py-2.5">
              <img
                src={organizationIsotipo}
                alt={organizationName}
                className="h-10 w-10 shrink-0"
              />
              <div className="min-w-0 leading-tight">
                <p className="truncate font-brand text-[10px] font-bold uppercase tracking-wider text-white">
                  {organizationName}
                </p>
                <p className="truncate text-[10px] font-semibold uppercase text-baq-green-300">
                  Secretaría de Educación
                </p>
              </div>
            </div>
          </div>
        )}

        {cornerAction}
      </div>

      {/* Navegación */}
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
                  'group relative flex min-h-11 w-full items-center rounded-xl py-2.5 text-sm font-medium transition-colors',
                  collapsed ? 'justify-center px-0' : 'gap-3 px-3.5',
                  isActive
                    ? 'bg-white/10 text-white'
                    : 'text-baq-blue-200 hover:bg-white/5 hover:text-white',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'absolute bottom-2 left-0 top-2 w-1 rounded-r-full bg-baq-yellow-400',
                      !isActive && 'hidden',
                    )}
                  />
                  <Icon
                    className={cn(
                      'h-5 w-5 shrink-0',
                      isActive ? 'text-baq-yellow-400' : 'text-baq-blue-300 group-hover:text-white',
                    )}
                  />
                  {/* Colapsado se oculta a la vista, pero el enlace conserva su nombre. */}
                  <span className={collapsed ? 'sr-only' : 'truncate font-brand'}>
                    {item.label}
                  </span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Perfil / acciones inferiores */}
      <div className="border-t border-white/10 p-4">
        <Button
          variant="ghost"
          onClick={onLogout}
          title={collapsed ? 'Cerrar sesión' : undefined}
          className={cn(
            'flex h-auto w-full rounded-xl bg-baq-blue-700/60 text-left font-normal text-baq-blue-100 hover:bg-baq-blue-700 hover:text-white',
            collapsed ? 'justify-center p-1.5' : 'justify-start gap-3 p-2.5',
          )}
        >
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-baq-green-600 font-brand text-sm font-bold text-white"
          >
            {userInitials(user.email)}
          </span>
          {!collapsed && (
            <span className="min-w-0 flex-1">
              <span className="block truncate font-brand text-sm font-semibold text-white">
                {user.email}
              </span>
              <span className="block truncate text-xs text-baq-blue-200">
                {roleLabel(user.role)}
              </span>
            </span>
          )}
          <span className="sr-only">Cerrar sesión</span>
          {!collapsed && <LogOut className="h-4 w-4 text-baq-blue-200" aria-hidden="true" />}
        </Button>
      </div>
    </>
  );
}

function userInitials(email: string): string {
  const base = email.split('@')[0] ?? 'U';
  const parts = base
    .replace(/[^a-zA-Z0-9]/g, ' ')
    .trim()
    .split(/\s+/);
  const first = parts[0]?.[0] ?? 'U';
  const second = parts[1]?.[0] ?? parts[0]?.[1] ?? '';
  return `${first}${second}`.toUpperCase();
}

function roleLabel(role: string): string {
  if (role === 'SUPER_ADMIN') return 'Superadministrador';
  if (role === 'INSTITUTION_ADMIN') return 'Administrador institucional';
  return 'Estudiante';
}
