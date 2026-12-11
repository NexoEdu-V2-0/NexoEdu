import type { Role } from '@nexoedu/shared';
import { homePathForRole } from '@/layouts/navigation.rules';

/**
 * Decide a dónde ir después del login.
 *
 * Solo aceptamos `redirectTo` si es una ruta interna: empieza por `/` pero no
 * por `//` ni `/\`, que el navegador trata como otro dominio. Si no, alguien
 * podría mandar un enlace de login que termine en una página falsa.
 *
 * @param redirectTo Valor del parámetro `?redirectTo=` (puede no venir).
 * @param role Rol con el que entró la persona.
 * @returns Ruta interna segura.
 */
export function pathAfterLogin(redirectTo: string | null, role: Role): string {
  if (!redirectTo) return homePathForRole(role);
  const isInternal =
    redirectTo.startsWith('/') && !redirectTo.startsWith('//') && !redirectTo.startsWith('/\\');
  // Volver al login después de entrar no tiene sentido.
  if (!isInternal || redirectTo.startsWith('/login')) return homePathForRole(role);
  return redirectTo;
}
