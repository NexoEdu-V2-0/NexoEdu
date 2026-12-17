import type { OccupationStatus, StudentStatus } from './students';

/** Orígenes de las campañas y sus inscripciones. */
export const CampaignOrigin = {
  DISTRICT: 'DISTRICT',
  INSTITUTIONAL: 'INSTITUTIONAL',
} as const;

/** Indica dónde vive la campaña referenciada por una inscripción. */
export type CampaignOrigin = (typeof CampaignOrigin)[keyof typeof CampaignOrigin];

/** Estados de una campaña. */
export const CampaignStatus = {
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  CLOSED: 'CLOSED',
} as const;

/** Estado de la campaña, que también se calcula a partir de sus fechas. */
export type CampaignStatus = (typeof CampaignStatus)[keyof typeof CampaignStatus];

/** Formas de seleccionar colegios para una campaña distrital. */
export const CampaignScope = {
  ALL: 'ALL',
  LOCALITIES: 'LOCALITIES',
  TENANTS: 'TENANTS',
} as const;

/** Alcance de la campaña distrital por colegio o por localidad del colegio. */
export type CampaignScope = (typeof CampaignScope)[keyof typeof CampaignScope];

/** Estados de la inscripción de un estudiante. */
export const EnrollmentStatus = {
  ENROLLED: 'ENROLLED',
  UPDATED: 'UPDATED',
} as const;

/** Indica si el estudiante ya actualizó sus datos en la campaña. */
export type EnrollmentStatus = (typeof EnrollmentStatus)[keyof typeof EnrollmentStatus];

/** Máximo de campañas institucionales abiertas por colegio, sin contar Graduados. */
export const MAX_OPEN_CAMPAIGNS_PER_SCHOOL = 20;

/** Filtros opcionales sobre el estudiante. Una lista vacía no filtra. */
export interface EligibilityCriteria {
  grades?: string[];
  statuses?: StudentStatus[];
  /** Localidades de residencia del estudiante. */
  localityIds?: number[];
  neighborhoodIds?: number[];
  minAge?: number;
  maxAge?: number;
  readyToGraduate?: boolean;
}

/** Campos de datos que una campaña puede pedirle al estudiante que actualice. */
export const CAMPAIGN_FIELDS_TO_UPDATE = [
  'email',
  'phone',
  'address',
  'localityId',
  'neighborhoodId',
  'occupationStatus',
  'occupationPlace',
  'occupationSince',
] as const;

/** Nombre de un campo que el estudiante puede actualizar desde una campaña. */
export type CampaignFieldToUpdate = (typeof CAMPAIGN_FIELDS_TO_UPDATE)[number];

/** Cuerpo de `POST /campaigns`. El colegio se toma de la sesión del administrador. */
export interface CampaignInput {
  title: string;
  /** Texto plano, máximo 2.000 caracteres. */
  description: string;
  /** ISO 8601 en UTC. Al crear no puede quedar en el pasado. */
  startsAt: string;
  /** ISO 8601 en UTC. Debe ser posterior a `startsAt`. */
  endsAt: string;
  /** Una campaña activa con inicio futuro se muestra como programada. */
  status: Extract<CampaignStatus, 'DRAFT' | 'ACTIVE'>;
  criteria?: EligibilityCriteria;
  fieldsToUpdate: CampaignFieldToUpdate[];
  /** Texto plano, máximo 1.000 caracteres. */
  emailMessage: string;
}

/** Cuerpo de `POST /district-campaigns`, con el alcance por colegio. */
export interface DistrictCampaignInput extends CampaignInput {
  scope: CampaignScope;
  /** Localidades de los colegios para `LOCALITIES`. */
  scopeLocalityIds?: number[];
  /** UUID de los colegios para `TENANTS`. */
  scopeTenantIds?: string[];
}

/**
 * Cuerpo de `PATCH /campaigns/:id`. Graduados solo admite cambios en
 * `title`, `description` y `emailMessage`. Para reabrir o extender se envía
 * el nuevo `endsAt`, posterior a hoy en Bogotá.
 */
export interface CampaignPatch extends Partial<Omit<CampaignInput, 'status'>> {
  status?: CampaignStatus;
}

/** Cuerpo de `PATCH /district-campaigns/:id`. El alcance se bloquea al iniciar. */
export interface DistrictCampaignPatch extends CampaignPatch {
  scope?: CampaignScope;
  scopeLocalityIds?: number[];
  scopeTenantIds?: string[];
}

/** Datos que comparten el detalle institucional y el distrital. */
interface CampaignDetails {
  id: string;
  title: string;
  description: string;
  startsAt: string;
  status: CampaignStatus;
  criteria: EligibilityCriteria;
  fieldsToUpdate: CampaignFieldToUpdate[];
  emailMessage: string;
  /** URL firmada desde HU-76. Queda en null cuando no hay una portada disponible. */
  imageUrl: string | null;
}

/** Respuesta de creación, lectura y edición de una campaña. */
export type CampaignDetail = CampaignDetails &
  (
    | { origin: 'INSTITUTIONAL'; isSystemCampaign: false; endsAt: string }
    | { origin: 'INSTITUTIONAL'; isSystemCampaign: true; endsAt: null }
    | {
        origin: 'DISTRICT';
        isSystemCampaign: false;
        endsAt: string;
        scope: CampaignScope;
        scopeLocalityIds: number[];
        scopeTenantIds: string[];
      }
  );

/**
 * Tarjeta de `GET /me/campaigns`: una campaña abierta que el estudiante cumple.
 * El estado de la tarjeta sale de `enrollmentStatus`: `null` = Nueva,
 * `ENROLLED` = Inscrito, `UPDATED` = Actualizado.
 */
export interface MyCampaignCard {
  origin: CampaignOrigin;
  id: string;
  title: string;
  description: string;
  /** ISO 8601 en UTC. */
  startsAt: string;
  /** ISO 8601 en UTC. Solo Graduados llega en `null` (no cierra). */
  endsAt: string | null;
  isSystemCampaign: boolean;
  /** Campos del formulario, en el orden de `CAMPAIGN_FIELDS_TO_UPDATE`. */
  fieldsToUpdate: CampaignFieldToUpdate[];
  /** URL firmada desde HU-76; `null` mientras no haya portada. */
  imageUrl: string | null;
  enrollmentStatus: EnrollmentStatus | null;
}

/**
 * Cuerpo de `PUT /me/campaigns/:origin/:id/data`. Solo se aceptan los campos
 * que la campaña pide en `fieldsToUpdate`; los que no se envían quedan igual.
 * Un cuerpo vacío `{}` vale como "mis datos siguen iguales" y también cuenta
 * como actualización (renueva el semáforo).
 *
 * `email` es el correo de contacto del estudiante, no el de inicio de sesión
 * (ese vive en `public.users` y no cambia por aquí).
 */
export interface CampaignDataUpdate {
  email?: string;
  phone?: string | null;
  address?: string | null;
  /** Si se cambia el barrio, tiene que ser de la localidad (la nueva o la que ya tenía). */
  localityId?: number;
  neighborhoodId?: number;
  occupationStatus?: OccupationStatus | null;
  occupationPlace?: string | null;
  /** `YYYY-MM-DD`, no puede ser futura. */
  occupationSince?: string | null;
}
