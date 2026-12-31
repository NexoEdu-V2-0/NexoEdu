import { Role } from '@nexoedu/shared';
import {
  ArrowRightLeft,
  FileText,
  FileUp,
  GraduationCap,
  House,
  Megaphone,
  School,
  ScrollText,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';

/** Una entrada del menú lateral. */
export interface NavItem {
  /** Texto que ve la persona. */
  label: string;
  /** Ruta interna a la que lleva. */
  href: string;
  /** Ícono de lucide-react. */
  icon: LucideIcon;
  /** No sale en modo soporte: la API solo deja verla al administrador del colegio. */
  hideInSupport?: boolean;
}

/** Un tramo de la miga de pan del header. */
export interface BreadcrumbItem {
  /** Texto visible. */
  label: string;
  /** Ruta a la que lleva; el último tramo no lleva enlace. */
  to?: string;
}

/**
 * Menú de cada rol. Las pantallas nuevas de S2 a S4 solo agregan su entrada
 * aquí; el layout no se toca. El estudiante no tiene menú: su "Mi perfil" va
 * en el menú de la cuenta.
 */
export const navItemsByRole: Record<Role, NavItem[]> = {
  [Role.SUPER_ADMIN]: [
    { label: 'Inicio', href: '/superadmin/dashboard', icon: House },
    { label: 'Instituciones', href: '/superadmin/schools', icon: School },
    { label: 'Campañas', href: '/superadmin/campaigns', icon: Megaphone },
    { label: 'Auditoría', href: '/superadmin/audit', icon: ScrollText },
  ],
  [Role.INSTITUTION_ADMIN]: [
    { label: 'Inicio', href: '/admin/dashboard', icon: House },
    { label: 'Estudiantes', href: '/admin/students', icon: GraduationCap },
    {
      label: 'Traslados y retiros',
      href: '/admin/exit-requests',
      icon: ArrowRightLeft,
      hideInSupport: true,
    },
    { label: 'Carga masiva', href: '/admin/imports', icon: FileUp },
    { label: 'Política de datos', href: '/admin/consent-policy', icon: ShieldCheck },
    { label: 'Campañas', href: '/admin/campaigns', icon: Megaphone },
    { label: 'Mi institución', href: '/admin/school', icon: School },
  ],
  [Role.STUDENT]: [
    { label: 'Mis campañas', href: '/student/campaigns', icon: Megaphone },
    { label: 'Mis trámites', href: '/student/requests', icon: FileText },
    { label: 'Mi institución', href: '/student/school', icon: School },
  ],
};

interface BreadcrumbRule {
  pattern: RegExp;
  /** Construye los tramos después de la raíz institucional. */
  build: (entityLabel: string | undefined, pathname: string) => BreadcrumbItem[];
}

/** Migas de la lista, el alta, la edición y el detalle de campañas. */
function campaignBreadcrumbs(base: string): BreadcrumbRule[] {
  const list = { label: 'Campañas', to: base };
  return [
    { pattern: new RegExp(`^${base}/?$`), build: () => [{ label: 'Campañas' }] },
    { pattern: new RegExp(`^${base}/new/?$`), build: () => [list, { label: 'Nueva' }] },
    {
      // Se edita desde el detalle, así que el detalle va en medio y con enlace.
      pattern: new RegExp(`^${base}/[^/]+/edit/?$`),
      build: (entityLabel, pathname) => [
        list,
        { label: entityLabel ?? 'Detalle de campaña', to: pathname.replace(/\/edit\/?$/, '') },
        { label: 'Editar' },
      ],
    },
    {
      pattern: new RegExp(`^${base}/[^/]+/?$`),
      build: (entityLabel) => [list, { label: entityLabel ?? 'Detalle de campaña' }],
    },
  ];
}

const BREADCRUMB_RULES: BreadcrumbRule[] = [
  {
    pattern: /^\/superadmin\/schools\/new\/?$/,
    build: () => [
      { label: 'Instituciones', to: '/superadmin/schools' },
      { label: 'Nueva institución' },
    ],
  },
  {
    pattern: /^\/superadmin\/schools\/[^/]+\/?$/,
    build: (entityLabel) => [
      { label: 'Instituciones', to: '/superadmin/schools' },
      { label: entityLabel ?? 'Detalle de institución' },
    ],
  },
  {
    pattern: /^\/superadmin\/schools\/?$/,
    build: () => [{ label: 'Instituciones' }],
  },
  { pattern: /^\/(admin|superadmin)\/dashboard\/?$/, build: () => [{ label: 'Inicio' }] },
  { pattern: /^\/superadmin\/audit\/?$/, build: () => [{ label: 'Auditoría' }] },
  {
    pattern: /^\/admin\/students\/new\/?$/,
    build: () => [{ label: 'Estudiantes', to: '/admin/students' }, { label: 'Nuevo estudiante' }],
  },
  {
    pattern: /^\/admin\/students\/[^/]+\/?$/,
    build: (entityLabel) => [
      { label: 'Estudiantes', to: '/admin/students' },
      { label: entityLabel ?? 'Detalle de estudiante' },
    ],
  },
  {
    pattern: /^\/admin\/students\/?$/,
    build: () => [{ label: 'Estudiantes' }],
  },
  {
    pattern: /^\/admin\/imports\/new\/?$/,
    build: () => [{ label: 'Carga masiva', to: '/admin/imports' }, { label: 'Nueva carga' }],
  },
  {
    pattern: /^\/admin\/imports\/[^/]+\/?$/,
    build: (entityLabel) => [
      { label: 'Carga masiva', to: '/admin/imports' },
      { label: entityLabel ?? 'Detalle de carga' },
    ],
  },
  {
    pattern: /^\/admin\/imports\/?$/,
    build: () => [{ label: 'Carga masiva' }],
  },
  { pattern: /^\/admin\/exit-requests\/?$/, build: () => [{ label: 'Traslados y retiros' }] },
  { pattern: /^\/admin\/consent-policy\/?$/, build: () => [{ label: 'Política de datos' }] },
  { pattern: /^\/admin\/school\/?$/, build: () => [{ label: 'Mi institución' }] },
  {
    // Distrital vista por el colegio: vuelve a su pestaña, no a la lista propia.
    pattern: /^\/admin\/campaigns\/district\/[^/]+\/?$/,
    build: (entityLabel) => [
      { label: 'Campañas', to: '/admin/campaigns?tab=distritales' },
      { label: entityLabel ?? 'Campaña distrital' },
    ],
  },
  // Las campañas son iguales para el admin y el superadmin; solo cambia la carpeta.
  ...['/admin/campaigns', '/superadmin/campaigns'].flatMap(campaignBreadcrumbs),
  { pattern: /^\/student\/campaigns\/?$/, build: () => [{ label: 'Mis campañas' }] },
  { pattern: /^\/student\/requests\/?$/, build: () => [{ label: 'Mis trámites' }] },
  { pattern: /^\/student\/school\/?$/, build: () => [{ label: 'Mi institución' }] },
  { pattern: /^\/student\/profile\/?$/, build: () => [{ label: 'Mi perfil' }] },
  { pattern: /^\/consent\/?$/, build: () => [{ label: 'Autorización de datos' }] },
  { pattern: /^\/account\/password\/?$/, build: () => [{ label: 'Cambiar contraseña' }] },
  { pattern: /^\/account\/mfa\/?$/, build: () => [{ label: 'Verificación en dos pasos' }] },
];

/**
 * Migas de pan para la cabecera.
 *
 * La primera miga es la institución (colegio o Alcaldía) y las siguientes salen
 * de la ruta. Los detalles de una entidad usan `entityLabel` cuando ya se conoce
 * su nombre; si no, muestran un nombre genérico.
 */
export function breadcrumbsFor(
  role: Role,
  pathname: string,
  institutionLabel: string,
  entityLabel?: string,
): BreadcrumbItem[] {
  const rule = BREADCRUMB_RULES.find((entry) => entry.pattern.test(pathname));
  const tail = rule
    ? rule.build(entityLabel, pathname)
    : [
        {
          label:
            navItemsByRole[role].find((item) => pathname.startsWith(item.href))?.label ??
            'Gestión Escolar',
        },
      ];
  return [{ label: institutionLabel }, ...tail];
}

/**
 * Nombre de la sección que muestra la cabecera para una ruta.
 *
 * Se conserva para compatibilidad con pruebas y usos puntuales; la cabecera usa
 * `breadcrumbsFor`.
 */
export function sectionLabelFor(role: Role, pathname: string): string {
  const items = breadcrumbsFor(role, pathname, '');
  return items[items.length - 1]?.label ?? 'Gestión Escolar';
}
