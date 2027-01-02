import {
  CAMPAIGN_FIELDS_TO_UPDATE,
  type CampaignDataUpdate,
  type CampaignFieldToUpdate,
  type CampaignStatus,
  type MyCampaignCard,
  type MyCampaignDocument,
  type MyEnrollment,
  type OccupationStatus,
} from '@nexoedu/shared';
import { toCampaignStages } from './campaign-stages.rules';
import { campaignStatus } from './campaigns.rules';
import { normalizeEmail } from '../../common/utils/normalize-email';
import {
  acceptsStudy,
  acceptsWork,
  findStudyWorkErrors,
  OCCUPATION_FIELDS,
} from '../students/occupation.rules';
import type { EligibleCampaignRow } from './eligibility.repository';

/** Datos del estudiante que una campaña puede cambiar, como se guardan en la base. */
export interface CampaignStudentData {
  email: string;
  phone: string | null;
  address: string | null;
  localityId: number;
  neighborhoodId: number;
  occupationStatus: OccupationStatus | null;
  studyPlace: string | null;
  /** Columna `date`: medianoche UTC. */
  studySince: Date | null;
  workPlace: string | null;
  /** Columna `date`: medianoche UTC. */
  workSince: Date | null;
}

/** Campos del cuerpo que hablan de la ocupación. */
const OCCUPATION_INPUT_FIELDS: readonly string[] = OCCUPATION_FIELDS;

/** Error de un campo, con el mismo formato de `details` de la API. */
export interface FieldError {
  field: string;
  message: string;
}

/**
 * Pasa una campaña elegible a la tarjeta de Mis campañas.
 * @param row Fila de `EligibilityRepository.listEligibleCampaigns`.
 * @param imageUrl URL firmada de la portada, o `null` si no tiene.
 * @returns la tarjeta, con los campos en el orden del contrato.
 */
export function toMyCampaignCard(
  row: EligibleCampaignRow,
  imageUrl: string | null = null,
): MyCampaignCard {
  return {
    origin: row.origin,
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    isSystemCampaign: row.isSystemCampaign,
    fieldsToUpdate: CAMPAIGN_FIELDS_TO_UPDATE.filter((field) => row.fieldsToUpdate.includes(field)),
    imageUrl,
    enrollmentStatus: row.enrollmentStatus,
  };
}

/** Inscripción como se guarda en el colegio. */
export interface EnrollmentRow {
  campaignOrigin: MyEnrollment['origin'];
  status: MyEnrollment['enrollmentStatus'];
  enrolledAt: Date;
  updatedAt: Date;
}

/**
 * Pasa una inscripción y su campaña a la fila de Mis inscripciones.
 * @param enrollment Inscripción del estudiante.
 * @param campaign Campaña institucional o distrital, abierta o cerrada.
 * @param extra URL de la portada, hora actual, si aún puede cambiar sus datos y su documento.
 */
export function toMyEnrollment(
  enrollment: EnrollmentRow,
  campaign: Omit<EligibleCampaignRow, 'origin' | 'isSystemCampaign' | 'enrollmentStatus'> & {
    isSystemCampaign?: boolean;
    status: CampaignStatus;
    stages: unknown;
  },
  extra: {
    now: Date;
    imageUrl: string | null;
    canUpdateData: boolean;
    document: MyCampaignDocument | null;
  },
): MyEnrollment {
  const card = toMyCampaignCard(
    {
      ...campaign,
      origin: enrollment.campaignOrigin,
      // Las distritales no tienen esa columna: Graduados siempre es del colegio.
      isSystemCampaign: campaign.isSystemCampaign ?? false,
      enrollmentStatus: enrollment.status,
    },
    extra.imageUrl,
  );
  return {
    ...card,
    enrollmentStatus: enrollment.status,
    status: campaignStatus(campaign, extra.now),
    enrolledAt: enrollment.enrolledAt.toISOString(),
    enrollmentUpdatedAt: enrollment.updatedAt.toISOString(),
    canUpdateData: extra.canUpdateData,
    stages: toCampaignStages(campaign),
    document: extra.document,
  };
}

/**
 * Campos que llegaron en el cuerpo (los `undefined` no cuentan: no se mandaron).
 * @param input Cuerpo ya validado por el DTO.
 * @returns los nombres de los campos enviados.
 */
export function sentFields(input: CampaignDataUpdate): CampaignFieldToUpdate[] {
  return CAMPAIGN_FIELDS_TO_UPDATE.filter((field) => input[field] !== undefined);
}

/** El estado con el que queda el estudiante: el enviado o, si no se mandó, el actual. */
function resultingStatus(
  current: OccupationStatus | null,
  input: CampaignDataUpdate,
): OccupationStatus | null {
  return input.occupationStatus !== undefined ? input.occupationStatus : current;
}

/**
 * Campos que se comparan para el historial. Si llega algo de ocupación entra
 * toda, porque cambiar de estado puede borrar una pareja que no se mandó.
 * @param input Cuerpo ya validado por el DTO.
 * @returns los campos del estudiante que este cuerpo puede haber cambiado.
 */
export function historyFields(input: CampaignDataUpdate): (keyof CampaignStudentData)[] {
  const fields: (keyof CampaignStudentData)[] = [];
  let touchesOccupation = false;
  for (const field of sentFields(input)) {
    if (OCCUPATION_INPUT_FIELDS.includes(field)) touchesOccupation = true;
    else fields.push(field as keyof CampaignStudentData);
  }
  return touchesOccupation ? [...fields, ...OCCUPATION_FIELDS] : fields;
}

/**
 * Revisa el cuerpo contra lo que pide la campaña.
 *
 * Un campo que la campaña no pide se rechaza en vez de ignorarse: así el
 * estudiante sabe que ese dato no se guardó, y nadie puede colar un cambio
 * por una campaña que no lo pide.
 * @param input Cuerpo ya validado por el DTO.
 * @param allowed Campos que pide la campaña.
 * @param currentStatus Ocupación que tiene hoy el estudiante.
 * @param today Fecha de hoy en Bogotá, `YYYY-MM-DD`.
 * @returns los errores por campo; vacío si todo está bien.
 */
export function findCampaignDataErrors(
  input: CampaignDataUpdate,
  allowed: readonly string[],
  currentStatus: OccupationStatus | null,
  today: string,
): FieldError[] {
  const errors: FieldError[] = sentFields(input)
    .filter((field) => !allowed.includes(field))
    .map((field) => ({ field, message: 'Esta campaña no pide actualizar este dato.' }));
  const status = resultingStatus(currentStatus, input);
  return [...errors, ...findStudyWorkErrors(status, input, today)];
}

/** Un texto vacío se guarda como null, igual que en el alta del estudiante. */
function textOrNull(value: string | null): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

/** `YYYY-MM-DD` como medianoche UTC, que es como se guarda una columna `date`. */
function dateOrNull(value: string | null): Date | null {
  return value ? new Date(value) : null;
}

/**
 * Aplica el cuerpo sobre los datos actuales. Lo que no se mandó queda igual,
 * salvo que se cambie el estado: ahí se vacía la pareja que ya no corresponde.
 * @param before Datos actuales del estudiante.
 * @param input Cuerpo ya validado (y revisado con `findCampaignDataErrors`).
 * @returns los datos como deben quedar.
 */
export function applyCampaignData(
  before: CampaignStudentData,
  input: CampaignDataUpdate,
): CampaignStudentData {
  const after = { ...before };
  if (input.email !== undefined) after.email = normalizeEmail(input.email);
  if (input.phone !== undefined) after.phone = textOrNull(input.phone);
  if (input.address !== undefined) after.address = textOrNull(input.address);
  if (input.localityId !== undefined) after.localityId = input.localityId;
  if (input.neighborhoodId !== undefined) after.neighborhoodId = input.neighborhoodId;
  if (input.occupationStatus !== undefined) after.occupationStatus = input.occupationStatus;

  if (input.studyPlace !== undefined) after.studyPlace = textOrNull(input.studyPlace);
  if (input.studySince !== undefined) after.studySince = dateOrNull(input.studySince);
  if (input.workPlace !== undefined) after.workPlace = textOrNull(input.workPlace);
  if (input.workSince !== undefined) after.workSince = dateOrNull(input.workSince);

  if (input.occupationStatus !== undefined) {
    if (!acceptsStudy(after.occupationStatus)) {
      after.studyPlace = null;
      after.studySince = null;
    }
    if (!acceptsWork(after.occupationStatus)) {
      after.workPlace = null;
      after.workSince = null;
    }
  }
  return after;
}
