import type { PageQuery, PageResult } from './pagination';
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

/** Tema de la campaña. Lista fija (HU-106). */
export const CampaignCategory = {
  DATA_UPDATE: 'DATA_UPDATE',
  HEALTH: 'HEALTH',
  EDUCATION: 'EDUCATION',
  EMPLOYMENT: 'EMPLOYMENT',
  CULTURE_SPORTS: 'CULTURE_SPORTS',
  OTHER: 'OTHER',
} as const;

/** De qué trata la campaña; solo sirve para mostrarla y filtrar. */
export type CampaignCategory = (typeof CampaignCategory)[keyof typeof CampaignCategory];

/** Parámetros de las listas de campañas. */
export interface CampaignListQuery extends PageQuery {
  /** Sin filtro trae todos los temas. */
  category?: CampaignCategory;
}

/** Máximo de campañas institucionales abiertas por colegio, sin contar Graduados. */
export const MAX_OPEN_CAMPAIGNS_PER_SCHOOL = 20;

/** Filtros opcionales sobre el estudiante. Una lista vacía no filtra. */
export interface EligibilityCriteria {
  grades?: string[];
  statuses?: StudentStatus[];
  /** Códigos del catálogo de géneros (`GET /catalogs`). */
  genderCodes?: string[];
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
  // Una campaña que pide ocupación pide `occupationStatus` y las parejas de estudio y trabajo.
  'studyPlace',
  'studySince',
  'workPlace',
  'workSince',
] as const;

/** Nombre de un campo que el estudiante puede actualizar desde una campaña. */
export type CampaignFieldToUpdate = (typeof CAMPAIGN_FIELDS_TO_UPDATE)[number];

/** Nombres fijos de la primera y la última etapa: solo se eligen las del medio. */
export const FIRST_CAMPAIGN_STAGE = 'Inscripciones';
export const LAST_CAMPAIGN_STAGE = 'Cierre';

/** Cuántas etapas puede tener una campaña que las usa, contando la primera y la última. */
export const MIN_CAMPAIGN_STAGES = 2;
export const MAX_CAMPAIGN_STAGES = 6;

/** Largos máximos de los textos de una etapa. */
export const CAMPAIGN_STAGE_NAME_MAX_LENGTH = 60;
export const CAMPAIGN_STAGE_MESSAGE_MAX_LENGTH = 500;
export const CAMPAIGN_STAGE_LINK_MAX_LENGTH = 300;

/**
 * Una etapa como la escribe quien lanza la campaña (HU-113). Las etapas son de
 * la campaña, iguales para todos los inscritos: no dicen nada de una persona.
 */
export interface CampaignStageInput {
  name: string;
  /** Texto plano que leen los inscritos. */
  message?: string;
  /** Enlace `http(s)` opcional, para lo que sigue en otra página. */
  link?: string | null;
  /** `YYYY-MM-DD`. Es una fecha estimada: la etapa no cambia sola al cumplirse. */
  estimatedEndDate?: string | null;
}

/** Una etapa como la devuelve la API. */
export interface CampaignStage {
  name: string;
  message: string;
  link: string | null;
  /** `YYYY-MM-DD`. En la primera etapa es el cierre de las inscripciones. */
  estimatedEndDate: string | null;
  /** Cuándo empezó, en ISO 8601 UTC; `null` si todavía no llega. */
  startedAt: string | null;
}

/**
 * Posición de la etapa en curso: la última que ya empezó.
 * @param stages Etapas de la campaña, en orden.
 * @returns la posición desde 0, o `-1` si la campaña no usa etapas.
 */
export function currentStageIndex(stages: readonly Pick<CampaignStage, 'startedAt'>[]): number {
  return stages.reduce((last, stage, index) => (stage.startedAt ? index : last), -1);
}

/**
 * Cuerpo de `POST /campaigns/:id/stages/advance` y de su par distrital.
 * Pasa a la etapa siguiente y avisa a los inscritos. No se puede devolver.
 */
export interface AdvanceCampaignStageRequest {
  /** Posición (desde 0) de la etapa que ve quien hace clic; evita avanzar dos veces. */
  fromStage: number;
  /** Mensaje de la etapa que empieza. Aquí sí es obligatorio. */
  message: string;
  link?: string | null;
  estimatedEndDate?: string | null;
  /** `true` para mandar también un correo a los inscritos. */
  sendEmail: boolean;
}

/** Estado del documento que devolvió un estudiante (HU-114). Sin enviar, es `null`. */
export const CampaignDocumentStatus = {
  IN_REVIEW: 'IN_REVIEW',
  APPROVED: 'APPROVED',
  RETURNED: 'RETURNED',
} as const;

/** En qué va el documento de un estudiante. */
export type CampaignDocumentStatus =
  (typeof CampaignDocumentStatus)[keyof typeof CampaignDocumentStatus];

/** Peso máximo de un documento de campaña, el de la institución o el del estudiante. */
export const CAMPAIGN_DOCUMENT_MAX_MB = 5;

/** Largos máximos de los textos del documento. */
export const CAMPAIGN_DOCUMENT_NAME_MAX_LENGTH = 80;
export const CAMPAIGN_DOCUMENT_TEXT_MAX_LENGTH = 500;

/** Días que se guarda lo que subió el estudiante después de terminar la campaña (ADR 0019). */
export const CAMPAIGN_DOCUMENT_RETENTION_DAYS = 90;

/** Datos del documento que la institución le pone a una campaña suya. */
export interface CampaignDocumentInput {
  /** Cómo se llama, por ejemplo "Autorización del acudiente". */
  name: string;
  /** Texto plano: qué hacer con él. */
  instructions: string;
  /** `true` si el estudiante lo debe devolver; `false` si solo lo descarga. */
  mustReturn: boolean;
  /** Último día para devolverlo, `YYYY-MM-DD`. */
  dueDate: string | null;
}

/** Documento de una campaña institucional. El archivo se pide aparte. */
export type CampaignDocument = CampaignDocumentInput;

/** El documento como lo ve el estudiante inscrito, con lo que él devolvió. */
export interface MyCampaignDocument extends CampaignDocument {
  /** `null` si no lo ha devuelto. */
  status: CampaignDocumentStatus | null;
  /** Por qué se lo devolvieron; solo con `RETURNED`. */
  returnReason: string | null;
  /** ISO 8601 en UTC. */
  submittedAt: string | null;
  /** `true` si hoy lo puede subir (o volver a subir). */
  canSubmit: boolean;
  /** `false` si no ha subido nada o el archivo ya se borró (ADR 0019). */
  hasFile: boolean;
}

/** Filtro de la revisión: un estado, o `PENDING` para los que no lo han devuelto. */
export type CampaignDocumentFilter = CampaignDocumentStatus | 'PENDING';

/** Parámetros de `GET /campaigns/:id/document/submissions`. */
export interface CampaignDocumentQuery extends PageQuery {
  status?: CampaignDocumentFilter;
}

/** Un estudiante inscrito y lo que devolvió. */
export interface CampaignDocumentSubmission {
  studentId: string;
  firstNames: string;
  lastNames: string;
  gradeCode: string;
  groupName: string | null;
  /** `null` si no lo ha devuelto. */
  status: CampaignDocumentStatus | null;
  returnReason: string | null;
  /** ISO 8601 en UTC. */
  submittedAt: string | null;
  /** ISO 8601 en UTC. */
  reviewedAt: string | null;
  /** Qué subió; `null` si nada o si el archivo ya se borró. */
  fileKind: 'PDF' | 'IMAGE' | null;
}

/** Respuesta de `GET /campaigns/:id/document/submissions`. */
export interface CampaignDocumentReview {
  pending: number;
  inReview: number;
  approved: number;
  returned: number;
  students: PageResult<CampaignDocumentSubmission>;
}

/** Cuerpo de `POST /campaigns/:id/document/submissions/:studentId/review`. */
export interface ReviewCampaignDocumentRequest {
  status: 'APPROVED' | 'RETURNED';
  /** Obligatorio al devolverlo; lo lee el estudiante. */
  reason?: string;
}

/** Cuerpo de `POST /campaigns`. El colegio se toma de la sesión del administrador. */
export interface CampaignInput {
  title: string;
  /** Texto plano, máximo 2.000 caracteres. */
  description: string;
  /** Si no se envía al crear, queda `DATA_UPDATE`. */
  category?: CampaignCategory;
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
  /**
   * Etapas de la campaña, todas y en orden (HU-113). Vacío o sin enviar = no usa.
   * Al editar, las que ya empezaron no se pueden quitar ni renombrar.
   */
  stages?: CampaignStageInput[];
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
  category: CampaignCategory;
  /** Etapas en orden; vacío si la campaña no usa. */
  stages: CampaignStage[];
  /** Documento de la institución (HU-114); `null` si no tiene. En una distrital siempre es `null`. */
  document: CampaignDocument | null;
  startsAt: string;
  status: CampaignStatus;
  /**
   * `true` si es un borrador que nunca se publicó y se puede descartar (HU-107).
   * Cuenta también el borrador vencido, que se muestra como cerrado.
   */
  canDiscard: boolean;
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
 * Campaña distrital vista por el admin de un colegio: solo lectura y con el
 * avance de sus propios estudiantes (HU-98). A propósito no trae el alcance,
 * porque la lista de colegios incluidos no es asunto de un colegio.
 */
export interface SchoolDistrictCampaign {
  id: string;
  title: string;
  description: string;
  category: CampaignCategory;
  /** Etapas que maneja la Alcaldía; aquí solo se consultan. Vacío si no usa. */
  stages: CampaignStage[];
  /** ISO 8601 en UTC. */
  startsAt: string;
  /** ISO 8601 en UTC. */
  endsAt: string;
  /** Nunca llega un borrador: solo `ACTIVE` o `CLOSED`. */
  status: CampaignStatus;
  /** URL firmada de la portada, que vence; `null` si no tiene. */
  imageUrl: string | null;
  /** Estudiantes de este colegio que hoy cumplen los criterios. */
  eligible: number;
  /** De esos, cuántos ya actualizaron sus datos en la campaña. */
  updated: number;
}

/**
 * Filtro del seguimiento de una campaña. Los tres se cuentan sobre los
 * estudiantes que hoy cumplen los criterios:
 * - `updated`: ya actualizaron sus datos en la campaña.
 * - `enrolled`: se inscribieron pero todavía no actualizan.
 * - `missing`: les falta actualizar (incluye a los inscritos sin actualizar y
 *   a los que nunca se inscribieron). Es la lista del recordatorio de HU-46.
 */
export const FollowUpState = {
  MISSING: 'missing',
  ENROLLED: 'enrolled',
  UPDATED: 'updated',
} as const;

/** Grupo de estudiantes que se quiere ver en el seguimiento. */
export type FollowUpState = (typeof FollowUpState)[keyof typeof FollowUpState];

/** Parámetros de `GET /campaigns/:origin/:id/follow-up` (y del `.csv`, sin paginar). */
export interface CampaignFollowUpQuery extends PageQuery {
  /** Sin filtro trae a todos los elegibles. */
  state?: FollowUpState;
  /** `search` busca por nombres o apellidos. `sort` no aplica: se ordena por colegio y apellidos. */
}

/** Fila de la tabla de seguimiento: un estudiante elegible y su inscripción. */
export interface CampaignFollowUpStudent {
  studentId: string;
  firstNames: string;
  lastNames: string;
  gradeCode: string;
  groupName: string | null;
  /** Nombre del colegio. Solo viene en campañas distritales; en las institucionales es `null`. */
  schoolName: string | null;
  /** `null` si no se ha inscrito. */
  enrollmentStatus: EnrollmentStatus | null;
  /** ISO 8601 en UTC, o `null` sin inscripción. */
  enrolledAt: string | null;
  /** Última vez que cambió la inscripción (al actualizar pasa a `UPDATED`). ISO 8601 en UTC. */
  enrollmentUpdatedAt: string | null;
}

/** Respuesta de `GET /campaigns/:origin/:id/follow-up`. */
export interface CampaignFollowUp {
  /** Estudiantes que hoy cumplen los criterios (en distritales, sumando los colegios del alcance). */
  eligible: number;
  /** Inscritos que todavía no actualizan. */
  enrolled: number;
  updated: number;
  /** `eligible - updated`. */
  missing: number;
  /** `updated / eligible * 100` con un decimal; 0 si no hay elegibles. */
  percentUpdated: number;
  /** Página de estudiantes según `state` y `search`. */
  students: PageResult<CampaignFollowUpStudent>;
}

/** Respuesta de `POST /campaigns/:origin/:id/remind`, que se llama sin cuerpo. */
export interface CampaignReminderResponse {
  /** Notificaciones in-app creadas. */
  notified: number;
  /** Correos encolados. El envío directo sin Redis no suma a este conteo. */
  emailsQueued: number;
  /** Destinatarios omitidos porque su cuenta está pendiente de activación. */
  skippedPendingActivation: number;
}

/** Contenido de `ApiErrorBody.details` para el 409 `REMINDER_TOO_SOON`. */
export interface CampaignReminderTooSoonDetails {
  /** Primer instante en que se puede volver a solicitar el envío, en ISO 8601 UTC. */
  nextAllowedAt: string;
}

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
  category: CampaignCategory;
  /** ISO 8601 en UTC. */
  startsAt: string;
  /** ISO 8601 en UTC. Solo Graduados llega en `null` (no cierra). */
  endsAt: string | null;
  isSystemCampaign: boolean;
  /** Campos del formulario, en el orden de `CAMPAIGN_FIELDS_TO_UPDATE`. */
  fieldsToUpdate: CampaignFieldToUpdate[];
  /** URL firmada de la portada, que vence; `null` si la campaña no tiene. */
  imageUrl: string | null;
  enrollmentStatus: EnrollmentStatus | null;
}

/**
 * Fila de `GET /me/campaigns/enrollments`: una campaña en la que el estudiante
 * se inscribió, aunque ya haya cerrado (HU-113).
 */
export interface MyEnrollment extends Omit<MyCampaignCard, 'enrollmentStatus'> {
  enrollmentStatus: EnrollmentStatus;
  status: CampaignStatus;
  /** ISO 8601 en UTC. */
  enrolledAt: string;
  /** Última vez que cambió la inscripción. ISO 8601 en UTC. */
  enrollmentUpdatedAt: string;
  /** `true` si todavía puede completar o corregir los datos que pide la campaña. */
  canUpdateData: boolean;
  /** Etapas en orden; vacío si la campaña no usa. */
  stages: CampaignStage[];
  /** Documento que dejó la institución, o `null`. */
  document: MyCampaignDocument | null;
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
  /** Dónde estudia: máximo 150 caracteres. Solo con `STUDYING` o `BOTH`. */
  studyPlace?: string | null;
  /** `YYYY-MM-DD`, no puede ser futura. Solo con `STUDYING` o `BOTH`. */
  studySince?: string | null;
  /** Dónde trabaja: máximo 150 caracteres. Solo con `WORKING` o `BOTH`. */
  workPlace?: string | null;
  /** `YYYY-MM-DD`, no puede ser futura. Solo con `WORKING` o `BOTH`. */
  workSince?: string | null;
}
