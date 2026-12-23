import { Role, type SessionUser } from '@nexoedu/shared';
import { useSyncExternalStore } from 'react';
import { useLocation } from 'react-router';
import { useSession } from '@/lib/auth/session';
import { getSupportAccess, subscribeSupportAccess, type SupportAccess } from './support-store';

/** Acceso de modo soporte abierto, o `null`. */
export function useSupportAccess(): SupportAccess | null {
  return useSyncExternalStore(subscribeSupportAccess, getSupportAccess);
}

/**
 * Indica si la pantalla es de solo consulta: las del colegio en modo soporte.
 *
 * Mira la ruta porque con "atrás" el superadmin puede volver a sus propias
 * pantallas con el acceso todavía abierto, y ahí sí puede editar.
 */
export function useReadOnly(): boolean {
  const access = useSupportAccess();
  const { pathname } = useLocation();
  return access !== null && pathname.startsWith('/admin/');
}

/**
 * Usuario con el que se pinta la pantalla. En modo soporte es el superadmin,
 * pero con el rol y el colegio que está viendo, para que el menú y el nombre
 * del colegio salgan como los ve su administrador.
 */
export function useViewedUser(): SessionUser | null {
  const { user } = useSession();
  const access = useSupportAccess();
  const readOnly = useReadOnly();
  if (!user || !access || !readOnly) return user;
  return {
    ...user,
    role: Role.INSTITUTION_ADMIN,
    tenantId: access.tenantId,
    tenantName: access.tenantName,
  };
}
