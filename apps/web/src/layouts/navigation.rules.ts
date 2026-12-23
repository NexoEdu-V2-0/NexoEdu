import { Role } from '@nexoedu/shared';

// Página donde aterriza cada rol después del login (contratos.md §5).
const HOME_BY_ROLE: Record<Role, string> = {
  [Role.SUPER_ADMIN]: '/superadmin/dashboard',
  [Role.INSTITUTION_ADMIN]: '/admin/dashboard',
  [Role.STUDENT]: '/student/profile',
};

/**
 * Devuelve la página de inicio de un rol.
 *
 * @param role Rol de la sesión.
 * @returns Ruta interna, por ejemplo `/superadmin/schools`.
 */
export function homePathForRole(role: Role): string {
  return HOME_BY_ROLE[role];
}
