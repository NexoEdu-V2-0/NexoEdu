import { KeyRound, LogOut, School, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
  /** Logo de la organización sobre fondo oscuro. `null` pinta un ícono genérico de colegio. */
  organizationIsotipo?: string | null;
  /** Línea bajo el nombre de la organización. */
  organizationSubtitle?: string;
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
  organizationSubtitle = 'Secretaría de Educación',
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
            <OrganizationMark src={organizationIsotipo} alt={`Isotipo ${organizationName}`} />
          </Button>
        ) : (
          <div className="min-w-0 text-left">
            <img src={nexoLogo} alt="NexoEdu" className="h-11 w-auto max-w-50" />

            {/* Cobranding de la organización: isotipo + texto. */}
            <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-white/10 bg-baq-blue-700/80 px-3 py-2.5">
              <OrganizationMark src={organizationIsotipo} alt={organizationName} />
              <div className="min-w-0 leading-tight">
                <p className="line-clamp-2 font-brand text-[10px] font-bold tracking-wider text-white uppercase">
                  {organizationName}
                </p>
                <p className="truncate text-[10px] font-semibold uppercase text-baq-green-300">
                  {organizationSubtitle}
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
                      'absolute bottom-2 left-0 top-2 w-1 rounded-r-full bg-baq-green-400',
                      !isActive && 'hidden',
                    )}
                  />
                  <Icon
                    className={cn(
                      'h-5 w-5 shrink-0',
                      isActive ? 'text-baq-green-400' : 'text-baq-blue-300 group-hover:text-white',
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

      {/* Perfil: la tarjeta abre el menú de la cuenta y el icono cierra la sesión. */}
      <div className="border-t border-white/10 p-4">
        <div
          className={cn(
            'flex items-center gap-1 rounded-xl bg-baq-blue-700/60 p-1.5',
            collapsed && 'justify-center',
          )}
        >
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  className={cn(
                    'h-auto min-w-0 justify-start gap-3 rounded-lg p-1 text-left font-normal text-baq-blue-100 hover:bg-white/5 hover:text-white aria-expanded:bg-white/10 aria-expanded:text-white',
                    !collapsed && 'flex-1',
                  )}
                />
              }
              title={collapsed ? user.email : undefined}
            >
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-baq-green-600 font-brand text-sm font-bold text-white"
              >
                {userInitials(user.email)}
              </span>
              <span className={collapsed ? 'sr-only' : 'min-w-0 flex-1'}>
                <span className="block truncate font-brand text-sm font-semibold text-white">
                  {user.email}
                </span>
                <span className="block truncate text-xs text-baq-blue-200">
                  {roleLabel(user.role)}
                </span>
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side={collapsed ? 'right' : 'top'}
              align="end"
              className="w-60 bg-baq-blue-700 p-1.5 text-white ring-white/10"
            >
              <DropdownMenuGroup>
                <DropdownMenuLabel className="px-2 py-1.5">
                  <span className="block font-brand text-sm font-semibold wrap-break-word text-white">
                    {/* Si no cabe, el correo baja de línea por la arroba. */}
                    {user.email.split('@')[0]}@<wbr />
                    {user.email.split('@')[1]}
                  </span>
                  <span className="block font-normal text-baq-blue-200">
                    {roleLabel(user.role)} · {organizationName}
                  </span>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator className="bg-white/10" />
              {/* TODO(T3.14F): activar esta opción cuando exista su pantalla. */}
              <PendingOption icon={KeyRound} label="Cambiar contraseña" />
              {/* Colapsado no cabe el icono al lado, así que la salida va aquí. */}
              {collapsed && (
                <>
                  <DropdownMenuSeparator className="bg-white/10" />
                  <DropdownMenuItem onClick={onLogout} className={menuItemClass}>
                    <LogOut aria-hidden="true" />
                    Cerrar sesión
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {!collapsed && (
            <Button
              variant="ghost"
              size="icon-lg"
              onClick={onLogout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="rounded-lg bg-white/5 text-baq-blue-200 hover:bg-white/15 hover:text-white"
            >
              <LogOut aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

// El menú va en los azules del sidebar para no desentonar.
const menuItemClass =
  'min-h-10 gap-2.5 px-2 text-baq-blue-100 focus:bg-white/10 focus:text-white not-data-[variant=destructive]:focus:**:text-white';

/** Opción que todavía no tiene pantalla: se ve, pero no se puede elegir. */
function PendingOption({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <DropdownMenuItem disabled className={menuItemClass}>
      <Icon aria-hidden="true" />
      {label}
      <span className="ml-auto text-[10px] font-semibold tracking-wide uppercase">Pronto</span>
    </DropdownMenuItem>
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
