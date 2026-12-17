import { Role } from '@nexoedu/shared';
import { FileUp, GraduationCap, School, ShieldCheck, type LucideIcon } from 'lucide-react';

/** Una entrada del menú lateral. */
export interface NavItem {
  /** Texto que ve la persona. */
  label: string;
  /** Ruta interna a la que lleva. */
  href: string;
  /** Ícono de lucide-react. */
  icon: LucideIcon;
}

/**
 * Menú de cada rol. Las pantallas nuevas de S2 a S4 solo agregan su entrada
 * aquí; el layout no se toca. El estudiante no tiene menú: su "Mi perfil" va
 * en el menú de la cuenta.
 */
export const navItemsByRole: Record<Role, NavItem[]> = {
  [Role.SUPER_ADMIN]: [{ label: 'Colegios', href: '/superadmin/schools', icon: School }],
  [Role.INSTITUTION_ADMIN]: [
    { label: 'Estudiantes', href: '/admin/students', icon: GraduationCap },
    { label: 'Carga masiva', href: '/admin/imports', icon: FileUp },
    { label: 'Política de datos', href: '/admin/consent-policy', icon: ShieldCheck },
  ],
  [Role.STUDENT]: [],
};

// Páginas que no están en el menú pero tienen su propio nombre en la cabecera.
// Van de la más específica a la más general: gana la primera que coincide.
const PAGE_LABELS: { pattern: RegExp; label: string }[] = [
  { pattern: /^\/admin\/students\/new\/?$/, label: 'Nuevo estudiante' },
  { pattern: /^\/admin\/students\/[^/]+\/?$/, label: 'Detalle de estudiante' },
  { pattern: /^\/admin\/imports\/new\/?$/, label: 'Nueva carga' },
  { pattern: /^\/admin\/imports\/[^/]+\/?$/, label: 'Detalle de carga' },
  { pattern: /^\/student\/profile/, label: 'Mi perfil' },
  { pattern: /^\/consent\/?$/, label: 'Autorización de datos' },
];

/**
 * Nombre de la sección que muestra la cabecera para una ruta.
 *
 * Las subrutas se quedan con el nombre de su entrada del menú (por ejemplo
 * /superadmin/schools/new es "Colegios"), salvo las de `PAGE_LABELS`, que el
 * diseño nombra aparte.
 *
 * @param role Rol de la sesión.
 * @param pathname Ruta actual.
 * @returns El nombre, o "Gestión Escolar" si la ruta no es de ninguna sección.
 */
export function sectionLabelFor(role: Role, pathname: string): string {
  const page = PAGE_LABELS.find((entry) => entry.pattern.test(pathname));
  if (page) return page.label;
  const section = navItemsByRole[role].find((item) => pathname.startsWith(item.href));
  return section?.label ?? 'Gestión Escolar';
}
