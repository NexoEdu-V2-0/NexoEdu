import { Role } from '@nexoedu/shared';
import { GraduationCap, School, UserRound, type LucideIcon } from 'lucide-react';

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
 * aquí; el layout no se toca.
 */
export const navItemsByRole: Record<Role, NavItem[]> = {
  [Role.SUPER_ADMIN]: [{ label: 'Colegios', href: '/superadmin/schools', icon: School }],
  [Role.INSTITUTION_ADMIN]: [
    { label: 'Estudiantes', href: '/admin/students', icon: GraduationCap },
  ],
  [Role.STUDENT]: [{ label: 'Mi perfil', href: '/student/profile', icon: UserRound }],
};
