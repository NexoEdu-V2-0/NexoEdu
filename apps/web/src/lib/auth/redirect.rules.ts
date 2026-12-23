import { Role, type SessionUser } from '@nexoedu/shared';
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

/**
 * Decide a dónde ir cuando la sesión se abre sin pasar por el login (por
 * ejemplo, al activar la cuenta). Si al estudiante le falta aceptar la
 * política, primero va a `/consent` (guia-frontend.md §5.1).
 *
 * @param user Rol y `mustConsent` del usuario de la sesión.
 * @returns Ruta interna.
 */
export function pathAfterActivation(user: { role: Role; mustConsent: boolean }): string {
  return user.mustConsent ? CONSENT_PATH : homePathForRole(user.role);
}

/** Ruta de la pantalla de consentimiento (HU-31F). */
export const CONSENT_PATH = '/consent';

/**
 * Indica si hay que mandar a la persona a `/consent` antes de dejarla seguir:
 * es un estudiante al que le falta aceptar la política vigente y no está ya
 * en esa pantalla (guia-frontend.md §5.6).
 *
 * @param user Rol y `mustConsent` del usuario de la sesión.
 * @param pathname Ruta actual.
 * @returns `true` si hay que redirigir.
 */
export function mustGoToConsent(
  user: { role: Role; mustConsent: boolean },
  pathname: string,
): boolean {
  return user.role === Role.STUDENT && user.mustConsent && pathname !== CONSENT_PATH;
}

/** Estado de la verificación en dos pasos, en el menú de la cuenta (HU-17F). */
export const MFA_ACCOUNT_PATH = '/account/mfa';
/** Recorrido para activarla. */
export const MFA_SETUP_PATH = '/account/mfa/setup';

/**
 * Indica si al ingresar hay que ofrecerle la verificación en dos pasos: es un
 * superadmin que no la tiene activa.
 *
 * @param user Rol y `mfaEnabled` del usuario. Sin `mfaEnabled` (una API que todavía
 * no la trae) no se ofrece, porque no habría con qué configurarla.
 */
export function shouldOfferMfa(user: Pick<SessionUser, 'role' | 'mfaEnabled'>): boolean {
  return user.role === Role.SUPER_ADMIN && user.mfaEnabled === false;
}
