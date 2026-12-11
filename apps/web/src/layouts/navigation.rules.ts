import { Role } from '@nexoedu/shared';

// Página donde aterriza cada rol después del login (contratos.md §5).
const HOME_BY_ROLE: Record<Role, string> = {
  [Role.SUPER_ADMIN]: '/superadmin/schools',
  [Role.INSTITUTION_ADMIN]: '/admin/students',
  [Role.STUDENT]: '/student/profile',
};

// Prefijo de las secciones privadas de cada rol.
const SECTION_BY_ROLE: Record<Role, string> = {
  [Role.SUPER_ADMIN]: '/superadmin',
  [Role.INSTITUTION_ADMIN]: '/admin',
  [Role.STUDENT]: '/student',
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

/**
 * Dice si un rol puede ver una ruta privada. Solo sirve para no mostrarle a
 * alguien una sección que no es suya; la seguridad de verdad la pone la API.
 *
 * @param role Rol de la sesión.
 * @param pathname Ruta actual, por ejemplo `/admin/students`.
 * @returns `true` si la ruta es de la sección de ese rol.
 */
export function canRoleSeePath(role: Role, pathname: string): boolean {
  const section = SECTION_BY_ROLE[role];
  // Comparamos con la barra final para que "/administracion" no pase por "/admin".
  return pathname === section || pathname.startsWith(`${section}/`);
}
