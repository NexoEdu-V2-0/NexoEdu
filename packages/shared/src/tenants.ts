import type { UserStatus } from './auth';

/**
 * Estados de un colegio (tenant). Espeja el enum `TenantStatus` de Prisma.
 *
 * - `PROVISIONING`: se está creando su schema; todavía no se puede usar.
 * - `ACTIVE`: listo para trabajar.
 * - `ERROR`: el provisioning falló; el superadmin puede reintentarlo.
 * - `INACTIVE`: desactivado por el superadmin (sus datos se conservan).
 */
export const TenantStatus = {
  PROVISIONING: 'PROVISIONING',
  ACTIVE: 'ACTIVE',
  ERROR: 'ERROR',
  INACTIVE: 'INACTIVE',
} as const;

/** Tipo de los valores posibles de {@link TenantStatus}. */
export type TenantStatus = (typeof TenantStatus)[keyof typeof TenantStatus];

/**
 * Cuerpo de `POST /tenants` (alta de colegio, solo superadmin).
 *
 * No lleva `localityId`: la localidad sale del barrio, así no puede llegar
 * un barrio que no pertenezca a la localidad enviada.
 */
export interface CreateTenantRequest {
  /** Nombre del colegio. */
  name: string;
  /** Código DANE: exactamente 12 dígitos. */
  daneCode: string;
  /** Id del barrio donde queda el colegio (catálogo de `GET /catalogs`). */
  neighborhoodId: number;
  /** Nombre del rector o rectora; es opcional y el colegio lo puede llenar después. */
  principalName?: string;
  /** Correo del primer administrador del colegio; recibe la invitación. */
  adminEmail: string;
}

/**
 * Cuerpo de `PATCH /tenants/:id` (HU-25, solo superadmin). Solo cambian los
 * campos que se envían; en los de contacto, `null` borra el dato.
 *
 * El código DANE, el slug, el schema y el estado no se cambian por aquí. La
 * localidad sale del barrio, igual que al crear el colegio.
 */
export interface UpdateTenantRequest {
  /** Nombre del colegio. */
  name?: string;
  /** Id del barrio donde queda el colegio (catálogo de `GET /catalogs`). */
  neighborhoodId?: number;
  /** Nombre del rector o rectora; `null` lo borra. */
  principalName?: string | null;
  address?: string | null;
  phone?: string | null;
  /** Correo de contacto del colegio; no es el de ningún usuario. */
  email?: string | null;
  website?: string | null;
}

/**
 * Resumen de un colegio: lo que devuelve el alta (202) y cada fila de la lista.
 */
export interface TenantSummary {
  id: string;
  name: string;
  daneCode: string;
  status: TenantStatus;
  /** Localidad calculada desde el barrio; solo para mostrar. */
  locality: { id: number; name: string };
  /** Fecha de creación en ISO 8601 (UTC). */
  createdAt: string;
  /**
   * URL firmada, que vence, del logo que subió el colegio; `null` si no tiene.
   * Nunca es la clave de almacenamiento.
   */
  logoUrl: string | null;
}

/** Administrador de un colegio, como aparece en el detalle. */
export interface TenantAdmin {
  id: string;
  email: string;
  /**
   * `PENDING_ACTIVATION` hasta que acepta la invitación; `DISABLED` si el
   * superadmin lo desactivó.
   */
  status: UserStatus;
}

/**
 * Cuerpo de `POST /tenants/:id/admins` (HU-24, solo superadmin).
 *
 * El correo recibe una invitación `ADMIN_INVITATION`. Tiene que ser una
 * cuenta nueva: si el correo ya tiene cuenta responde 409, igual que
 * `POST /tenants`, por la regla de una sola membresía activa. Responde 201
 * con un `TenantAdmin` en estado `PENDING_ACTIVATION`.
 */
export interface CreateTenantAdminRequest {
  email: string;
}

/** Estados que el superadmin puede dejar a un administrador de colegio. */
export type TenantAdminStatus = Extract<UserStatus, 'ACTIVE' | 'DISABLED'>;

/**
 * Cuerpo de `PATCH /tenants/:id/admins/:userId` (HU-24, solo superadmin).
 *
 * `DISABLED` cierra la membresía (`ended_at`, `end_reason = DEACTIVATED`),
 * deshabilita la cuenta y revoca sus sesiones y enlaces de activación.
 * `ACTIVE` abre una membresía nueva y la cuenta vuelve a `ACTIVE`, o a
 * `PENDING_ACTIVATION` si nunca se activó. Responde 200 con el `TenantAdmin`.
 */
export interface UpdateTenantAdminStatusRequest {
  status: TenantAdminStatus;
}

/** Detalle de un colegio (`GET /tenants/:id`, solo superadmin). */
export interface TenantDetail extends TenantSummary {
  /**
   * Administradores del colegio, incluidos los desactivados (`DISABLED`),
   * para que el superadmin pueda reactivarlos.
   */
  admins: TenantAdmin[];
  /** Estudiantes en el schema del colegio; 0 mientras no esté `ACTIVE`. */
  studentCount: number;
  /** Última migración tenant aplicada; `null` si aún no tiene. */
  schemaVersion: string | null;
  /** Mensaje corto de por qué falló la preparación; solo con estado `ERROR`. */
  provisioningError: string | null;
  /** Barrio del colegio, para la fila "Barrio" de "Datos del colegio" (HU-24F). */
  neighborhood: { id: number; name: string };
  /** Nombre del rector o rectora; `null` si no se ha registrado. */
  principalName: string | null;
  /** Dirección del colegio; `null` si no se ha registrado. */
  address: string | null;
  phone: string | null;
  /** Correo de contacto del colegio; no es el de ningún usuario. */
  email: string | null;
  website: string | null;
}

/**
 * Respuesta de `GET /school/logo` y `PUT /school/logo` (HU-26): el logo del
 * colegio de la sesión.
 */
export interface SchoolLogo {
  /** URL firmada que vence; `null` si el colegio no tiene logo. */
  logoUrl: string | null;
}

/**
 * Respuesta de `GET /school` (HU-89): los datos públicos de contacto del colegio
 * del estudiante. No lleva datos internos como el DANE, el schema o el estado.
 */
export interface SchoolInfo {
  /** Nombre del colegio. */
  name: string;
  /** Nombre del rector o rectora; `null` si el colegio no lo ha registrado. */
  principalName: string | null;
  /** Dirección; `null` si el colegio no la ha registrado. */
  address: string | null;
  /** Barrio donde queda el colegio. */
  neighborhood: { id: number; name: string };
  /** Teléfono de contacto; `null` si no se ha registrado. */
  phone: string | null;
  /** Correo de contacto del colegio (no es el de ningún usuario); `null` si no hay. */
  email: string | null;
  /** Sitio web; `null` si no se ha registrado. */
  website: string | null;
  /** URL firmada del logo, que vence; `null` si el colegio no tiene logo. */
  logoUrl: string | null;
}

/**
 * Respuesta de `GET /school` para el admin del colegio y de `PATCH /school`
 * (HU-99): lo mismo que ve el estudiante más los datos oficiales.
 */
export interface MySchool extends SchoolInfo {
  daneCode: string;
  status: TenantStatus;
  /** Localidad calculada desde el barrio; solo para mostrar. */
  locality: { id: number; name: string };
  /** Fecha de creación en ISO 8601 (UTC). */
  createdAt: string;
}

/**
 * Cuerpo de `PATCH /school` (HU-99, solo admin del colegio). Solo cambia lo que
 * llegue; `null` borra el dato. El nombre, el DANE y el barrio los edita el
 * superadmin con `PATCH /tenants/:id`.
 */
export type UpdateSchoolContactRequest = Pick<
  UpdateTenantRequest,
  'principalName' | 'address' | 'phone' | 'email' | 'website'
>;

/**
 * Cabecera que manda el front mientras dura el modo soporte (HU-21). La API solo
 * la acepta de un superadmin con una sesión vigente, y solo en peticiones GET.
 */
export const CONTEXTUAL_ACCESS_HEADER = 'x-tenant-id' as const;

/** Largo mínimo del motivo de acceso, contado sin los espacios de los extremos. */
export const CONTEXTUAL_ACCESS_REASON_MIN_LENGTH = 10;

/** Largo máximo del motivo de acceso, contado sin los espacios de los extremos. */
export const CONTEXTUAL_ACCESS_REASON_MAX_LENGTH = 300;

/** Minutos que dura una sesión de acceso contextual antes de vencer. */
export const CONTEXTUAL_ACCESS_DURATION_MINUTES = 30;

/** Cuerpo de `POST /tenants/:id/contextual-access` (HU-21, solo superadmin). */
export interface OpenContextualAccessRequest {
  /** Por qué se necesita entrar al colegio; queda guardado con la sesión. */
  reason: string;
}

/** Respuesta 201 al abrir el acceso contextual a un colegio. */
export interface ContextualAccessSession {
  /** Colegio al que se entra; es el valor que va en la cabecera. */
  tenantId: string;
  /**
   * Cuándo vence, en ISO 8601 (UTC). El front lo usa para el banner y la
   * cuenta regresiva.
   */
  expiresAt: string;
}
