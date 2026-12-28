import { Role } from '@nexoedu/shared';
import { canUseContextualAccess } from '../../core/contextual-access/contextual-access.rules';

/** Lo que se necesita saber de una petición para decidir sobre el modo soporte. */
export interface ContextualRoleCheck {
  /** Roles que admite la ruta (`@Roles`). */
  routeRoles: readonly Role[];
  userRole: Role;
  method: string;
  hasContextualHeader: boolean;
  /** La ruta está marcada con `@TenantScoped()`. */
  isTenantScoped: boolean;
  /** La ruta está marcada con `@NoContextualAccess()`. */
  blocksContextualAccess: boolean;
}

/**
 * Decide si el superadmin puede pasar el RolesGuard en una ruta del administrador
 * de colegio. Aquí no se valida la sesión: eso lo hace el TenantGuard, que corre
 * después y solo en rutas de colegio, por eso se exige que la ruta lo sea.
 * Las rutas cerradas al modo soporte (las exportaciones con datos personales) quedan fuera.
 *
 * @returns `true` solo para una lectura de colegio con la cabecera de acceso contextual.
 */
export function allowsContextualSuperAdmin(check: ContextualRoleCheck): boolean {
  return (
    check.userRole === Role.SUPER_ADMIN &&
    check.routeRoles.includes(Role.INSTITUTION_ADMIN) &&
    check.hasContextualHeader &&
    check.isTenantScoped &&
    !check.blocksContextualAccess &&
    canUseContextualAccess(check.method)
  );
}
