import {
  CAMPAIGN_FIELDS_TO_UPDATE,
  type CampaignDataUpdate,
  type CampaignFieldToUpdate,
  type MyCampaignCard,
  type OccupationStatus,
} from '@nexoedu/shared';
import { normalizeEmail } from '../../common/utils/normalize-email';
import type { EligibleCampaignRow } from './eligibility.repository';

/** Datos del estudiante que una campaña puede cambiar, como se guardan en la base. */
export interface CampaignStudentData {
  email: string;
  phone: string | null;
  address: string | null;
  localityId: number;
  neighborhoodId: number;
  occupationStatus: OccupationStatus | null;
  occupationPlace: string | null;
  /** Columna `date`: medianoche UTC. */
  occupationSince: Date | null;
}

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
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    isSystemCampaign: row.isSystemCampaign,
    fieldsToUpdate: CAMPAIGN_FIELDS_TO_UPDATE.filter((field) => row.fieldsToUpdate.includes(field)),
    imageUrl,
    enrollmentStatus: row.enrollmentStatus,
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

/**
 * Revisa el cuerpo contra lo que pide la campaña.
 *
 * Un campo que la campaña no pide se rechaza en vez de ignorarse: así el
 * estudiante sabe que ese dato no se guardó, y nadie puede colar un cambio
 * por una campaña que no lo pide.
 * @param input Cuerpo ya validado por el DTO.
 * @param allowed Campos que pide la campaña.
 * @param today Fecha de hoy en Bogotá, `YYYY-MM-DD`.
 * @returns los errores por campo; vacío si todo está bien.
 */
export function findCampaignDataErrors(
  input: CampaignDataUpdate,
  allowed: readonly string[],
  today: string,
): FieldError[] {
  const errors: FieldError[] = sentFields(input)
    .filter((field) => !allowed.includes(field))
    .map((field) => ({ field, message: 'Esta campaña no pide actualizar este dato.' }));
  if (input.occupationSince && input.occupationSince > today) {
    errors.push({ field: 'occupationSince', message: 'La fecha no puede ser futura.' });
  }
  return errors;
}

/** Un texto vacío se guarda como null, igual que en el alta del estudiante. */
function textOrNull(value: string | null): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

/**
 * Aplica el cuerpo sobre los datos actuales. Lo que no se mandó queda igual.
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
  if (input.occupationPlace !== undefined)
    after.occupationPlace = textOrNull(input.occupationPlace);
  if (input.occupationSince !== undefined) {
    after.occupationSince = input.occupationSince ? new Date(input.occupationSince) : null;
  }
  return after;
}
