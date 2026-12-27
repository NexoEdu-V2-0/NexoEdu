import { Role, type SessionUser } from '@nexoedu/shared';
import { ChevronDown, KeyRound, LogOut, ShieldCheck, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { accountInitials } from '@/components/layout/account.rules';
import { cn } from '@/lib/utils';

/** Datos de la cuenta que comparten la tarjeta del sidebar y la isla del celular. */
export interface AccountMenuProps {
  /** Usuario en sesión. */
  user: SessionUser;
  /** Cierra sesión. */
  onLogout: () => void;
  /** Se llama al elegir una opción que lleva a otra pantalla (el menú del celular lo usa para cerrarse). */
  onNavigate?: () => void;
}

/**
 * Opciones del menú de la cuenta. Sin cabecera, porque el nombre ya se ve en la
 * tarjeta o en la isla: sección "Cuenta" (solo el estudiante tiene "Mi perfil" y
 * solo el superadmin "Verificación en dos pasos"), separador y "Cerrar sesión".
 */
function AccountMenuItems({ user, onLogout, onNavigate }: AccountMenuProps) {
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel className="px-2 pt-1.5 pb-0.5 font-brand text-[11px] font-bold tracking-[0.06em] text-baq-blue-200 uppercase">
          Cuenta
        </DropdownMenuLabel>
        {user.role === Role.STUDENT ? (
          <DropdownMenuItem
            className={menuItemClass}
            render={<Link to="/student/profile" />}
            onClick={onNavigate}
          >
            <UserRound aria-hidden="true" />
            Mi perfil
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          className={menuItemClass}
          render={<Link to="/account/password" />}
          onClick={onNavigate}
        >
          <KeyRound aria-hidden="true" />
          Cambiar contraseña
        </DropdownMenuItem>
        {/* `mfaEnabled` solo llega para el superadmin. */}
        {user.mfaEnabled !== undefined ? (
          <DropdownMenuItem
            className={menuItemClass}
            render={<Link to="/account/mfa" />}
            onClick={onNavigate}
          >
            <ShieldCheck aria-hidden="true" />
            Verificación en dos pasos
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuGroup>
      <DropdownMenuSeparator className="mx-0 my-1 bg-white/10" />
      <DropdownMenuItem onClick={onLogout} className={menuItemClass}>
        <LogOut aria-hidden="true" />
        Cerrar sesión
      </DropdownMenuItem>
    </>
  );
}

// Ítems del popover en los azules del sidebar para no desentonar.
const menuItemClass =
  'min-h-10 cursor-pointer gap-2.5 rounded-lg px-2 text-sm font-medium text-baq-blue-100 focus:bg-white/10 focus:text-white data-highlighted:bg-white/10 data-highlighted:text-white data-highlighted:**:text-white not-data-[variant=destructive]:focus:**:text-white [&_svg]:text-baq-blue-200';

// Fondo baq-blue-500: el mismo del botón de expandir del sidebar colapsado.
const popupClass = 'bg-baq-blue-500 p-1.5 text-white ring-white/10';

/** Propiedades de la tarjeta de la cuenta del sidebar. */
export interface AccountCardProps extends AccountMenuProps {
  /** Sidebar colapsado: queda solo el avatar y la salida va dentro del popover. */
  collapsed?: boolean;
}

/**
 * Tarjeta de la cuenta, abajo en el sidebar de escritorio. Son dos botones que
 * se ven como uno: la tarjeta abre el popover y el ícono cierra la sesión.
 */
export function AccountCard({ collapsed = false, ...props }: AccountCardProps) {
  const { user, onLogout } = props;
  const { displayName } = user;
  return (
    <div
      className={cn(
        'flex items-stretch overflow-hidden rounded-xl border border-white/10 bg-baq-blue-700/45 has-aria-expanded:bg-white/8',
        collapsed && 'justify-center border-0 bg-transparent has-aria-expanded:bg-transparent',
      )}
    >
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            'flex min-w-0 items-center text-left text-white outline-none hover:bg-white/5 data-popup-open:bg-white/10 data-popup-open:text-white',
            collapsed ? 'size-11 justify-center rounded-xl p-0' : 'flex-1 gap-3 p-2.5',
          )}
          title={collapsed ? user.email : undefined}
          aria-label={collapsed ? `Cuenta de ${displayName ?? user.email}` : undefined}
        >
          <Avatar user={user} size="sm" />
          {!collapsed && <AccountLines user={user} />}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side={collapsed ? 'right' : 'top'}
          align={collapsed ? 'end' : 'start'}
          sideOffset={8}
          className={cn(popupClass, collapsed ? 'w-60' : 'w-64')}
        >
          <AccountMenuItems {...props} />
        </DropdownMenuContent>
      </DropdownMenu>

      {!collapsed && (
        <button
          type="button"
          onClick={onLogout}
          title="Cerrar sesión"
          aria-label="Cerrar sesión"
          className="flex w-12 shrink-0 items-center justify-center text-baq-blue-100 outline-none hover:bg-white/10 hover:text-white"
        >
          <LogOut className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/**
 * Isla de la cuenta: primera pieza del menú del celular. Botón de ancho
 * completo con flecha; al abrirse, el popover queda pegado debajo y forman
 * una sola pieza que se dibuja encima de la navegación (no la empuja).
 */
export function AccountIsland(props: AccountMenuProps) {
  const { user, onLogout, onNavigate } = props;
  // Si el popover se cierra porque el usuario eligió una opción (y con ella sale del menú),
  // se destruye al instante. Si solo lo cierra el botón, conserva su animación.
  const [leaving, setLeaving] = useState(false);
  const [open, setOpen] = useState(false);
  // También se cierra al instante si la ruta cambia por fuera del menú (por ejemplo, con el
  // gesto o el botón de "atrás" del celular): ahí no pasa por ninguna opción.
  const { pathname } = useLocation();
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setLeaving(true);
    setOpen(false);
  }
  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        if (next) setLeaving(false);
        setOpen(next);
      }}
    >
      <DropdownMenuTrigger className="group/island flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-baq-blue-700/45 px-3 py-2.5 text-left text-white outline-none aria-expanded:rounded-b-none aria-expanded:border-b-transparent aria-expanded:bg-baq-blue-500 data-popup-open:bg-baq-blue-500 data-popup-open:text-white">
        <Avatar user={user} size="md" />
        <AccountLines user={user} />
        <ChevronDown
          className="size-4 shrink-0 text-baq-blue-100 transition-transform group-aria-expanded/island:rotate-180"
          aria-hidden="true"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="start"
        sideOffset={0}
        className={cn(
          popupClass,
          'rounded-t-none rounded-b-2xl border border-t-0 border-white/10 shadow-[0_16px_24px_-8px_rgb(0_0_0/0.35)] ring-0',
          // El popover vive en un portal: si se queda animando mientras el drawer se cierra,
          // se ve desfasado sobre la pantalla nueva.
          leaving && 'data-closed:hidden',
        )}
      >
        {/* Filete fino que marca la unión con la isla. */}
        <DropdownMenuSeparator className="mx-0 mt-0 mb-1 bg-white/10" />
        <AccountMenuItems
          {...props}
          onLogout={() => {
            setLeaving(true);
            onLogout();
          }}
          onNavigate={() => {
            setLeaving(true);
            onNavigate?.();
          }}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Nombre y correo; sin nombre, el correo va solo. El rol no se muestra. */
function AccountLines({ user }: Pick<AccountMenuProps, 'user'>) {
  // La API manda `displayName` solo para el estudiante; a los admin se les muestra el correo.
  const { email, displayName } = user;
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-semibold text-white">
        {displayName ?? email}
      </span>
      {displayName ? (
        <span className="block truncate text-[13px] text-baq-blue-100">{email}</span>
      ) : null}
    </span>
  );
}

/** Avatar con iniciales (todavía no hay fotos de perfil). */
function Avatar({ user, size }: Pick<AccountMenuProps, 'user'> & { size: 'sm' | 'md' }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-xl bg-baq-green-600 font-brand font-bold text-white',
        size === 'sm' ? 'size-9 text-sm' : 'size-10',
      )}
    >
      {accountInitials(user.displayName ?? user.email)}
    </span>
  );
}
