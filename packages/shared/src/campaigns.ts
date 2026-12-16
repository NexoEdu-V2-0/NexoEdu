import type { StudentStatus } from './students';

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
