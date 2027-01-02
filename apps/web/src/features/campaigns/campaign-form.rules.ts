import {
  CampaignCategory,
  CampaignOrigin,
  CampaignScope,
  type CampaignDetail,
  type CampaignFieldToUpdate,
  type CampaignInput,
  type DistrictCampaignInput,
  type DistrictCampaignPatch,
  type EligibilityCriteria,
  type StudentStatus,
} from '@nexoedu/shared';
import { z } from 'zod';
import { endOfBogotaDay, toBogotaDay } from './campaigns.rules';
import {
  documentFormSchema,
  EMPTY_DOCUMENT,
  toDocumentForm,
  type DocumentFormValue,
} from './document.rules';
import { stageFormSchema, toStageForms, toStageInputs, type StageFormValue } from './stages.rules';

export const TITLE_MAX = 120;
export const DESCRIPTION_MAX = 2000;
export const EMAIL_MESSAGE_MAX = 1000;

// La API rechaza un inicio en el pasado. Si empieza hoy mandamos "ahora" más
// este margen, para que no quede atrás mientras viaja la petición.
const START_MARGIN_MS = 60_000;

/** Lo que se edita en el formulario. Las edades son texto porque pueden ir vacías. */
export interface CampaignFormValues {
  title: string;
  description: string;
  category: CampaignCategory;
  /** Días de Bogotá, `YYYY-MM-DD`. */
  startsOn: string;
  endsOn: string;
  grades: string[];
  statuses: StudentStatus[];
  genderCodes: string[];
  localityIds: number[];
  neighborhoodIds: number[];
  minAge: string;
  maxAge: string;
  readyToGraduate: boolean;
  fieldsToUpdate: CampaignFieldToUpdate[];
  emailMessage: string;
  /** Vacío = la campaña no usa etapas. */
  stages: StageFormValue[];
  /** Solo en las institucionales. Se guarda aparte, porque lleva un archivo. */
  document: DocumentFormValue;
  scope: CampaignScope;
  scopeLocalityIds: number[];
  scopeTenantIds: string[];
}

/** Valores con los que abre una campaña nueva. */
export const EMPTY_CAMPAIGN_FORM: CampaignFormValues = {
  title: '',
  description: '',
  category: CampaignCategory.DATA_UPDATE,
  startsOn: '',
  endsOn: '',
  grades: [],
  statuses: [],
  genderCodes: [],
  localityIds: [],
  neighborhoodIds: [],
  minAge: '',
  maxAge: '',
  readyToGraduate: false,
  fieldsToUpdate: ['email', 'phone', 'address'],
  emailMessage: '',
  stages: [],
  document: EMPTY_DOCUMENT,
  scope: CampaignScope.ALL,
  scopeLocalityIds: [],
  scopeTenantIds: [],
};

/** Inicio del día en Bogotá o, si es hoy, el momento actual con un margen. */
export function startOfCampaign(day: string, now: Date): string {
  if (day === toBogotaDay(now)) return new Date(now.getTime() + START_MARGIN_MS).toISOString();
  return new Date(`${day}T00:00:00-05:00`).toISOString();
}

/** Pasa una campaña guardada a los valores del formulario. */
export function toCampaignForm(campaign: CampaignDetail): CampaignFormValues {
  const { criteria } = campaign;
  const district = campaign.origin === CampaignOrigin.DISTRICT ? campaign : null;
  return {
    title: campaign.title,
    description: campaign.description,
    category: campaign.category,
    startsOn: toBogotaDay(campaign.startsAt),
    endsOn: campaign.endsAt ? toBogotaDay(campaign.endsAt) : '',
    grades: criteria.grades ?? [],
    statuses: criteria.statuses ?? [],
    genderCodes: criteria.genderCodes ?? [],
    localityIds: criteria.localityIds ?? [],
    neighborhoodIds: criteria.neighborhoodIds ?? [],
    minAge: criteria.minAge?.toString() ?? '',
    maxAge: criteria.maxAge?.toString() ?? '',
    readyToGraduate: criteria.readyToGraduate ?? false,
    fieldsToUpdate: campaign.fieldsToUpdate,
    emailMessage: campaign.emailMessage,
    stages: toStageForms(campaign.stages),
    document: toDocumentForm(campaign.document),
    scope: district?.scope ?? CampaignScope.ALL,
    scopeLocalityIds: district?.scopeLocalityIds ?? [],
    scopeTenantIds: district?.scopeTenantIds ?? [],
  };
}

/** Si la campaña ya empezó: el inicio, los criterios y el alcance quedan fijos. */
export function hasStarted(campaign: CampaignDetail | undefined, now: Date): boolean {
  return campaign !== undefined && new Date(campaign.startsAt) <= now;
}

const isAge = (value: string) => value === '' || (/^\d{1,3}$/.test(value) && Number(value) <= 120);

/**
 * Validación del formulario. Repite las reglas de la API para avisar antes de
 * enviar; la API vuelve a validar.
 *
 * @param campaign Campaña que se edita, o `undefined` si es nueva.
 * @param now Instante que se toma como "hoy" (en Bogotá).
 */
export function campaignFormSchema(
  campaign: CampaignDetail | undefined,
  now: Date,
): z.ZodType<CampaignFormValues, CampaignFormValues> {
  const today = toBogotaDay(now);
  const before = campaign ? toCampaignForm(campaign) : null;

  return z
    .object({
      title: z
        .string()
        .trim()
        .min(1, 'Escribe un título para la campaña.')
        .max(TITLE_MAX, `El título no puede pasar de ${TITLE_MAX} caracteres.`),
      description: z
        .string()
        .trim()
        .min(1, 'Escribe una descripción.')
        .max(DESCRIPTION_MAX, 'La descripción no puede pasar de 2.000 caracteres.'),
      emailMessage: z
        .string()
        .trim()
        .max(EMAIL_MESSAGE_MAX, 'El mensaje no puede pasar de 1.000 caracteres.'),
      category: z.custom<CampaignCategory>(),
      startsOn: z.string(),
      endsOn: z.string(),
      grades: z.array(z.string()),
      statuses: z.array(z.custom<StudentStatus>()),
      genderCodes: z.array(z.string()),
      localityIds: z.array(z.number()),
      neighborhoodIds: z.array(z.number()),
      minAge: z.string().trim().refine(isAge, 'Escribe una edad válida.'),
      maxAge: z.string().trim().refine(isAge, 'Escribe una edad válida.'),
      readyToGraduate: z.boolean(),
      fieldsToUpdate: z.array(z.custom<CampaignFieldToUpdate>()),
      stages: z.array(stageFormSchema),
      document: documentFormSchema,
      scope: z.custom<CampaignScope>(),
      scopeLocalityIds: z.array(z.number()),
      scopeTenantIds: z.array(z.string()),
    })
    .superRefine((values, context) => {
      // En Graduados solo se editan los textos, que ya se revisaron arriba.
      if (campaign?.isSystemCampaign) return;
      const fail = (path: keyof CampaignFormValues, message: string) =>
        context.addIssue({ code: 'custom', path: [path], message });

      const startChanged = values.startsOn !== before?.startsOn;
      const endChanged = values.endsOn !== before?.endsOn;
      if (!values.startsOn) fail('startsOn', 'Elige la fecha de inicio.');
      else if (startChanged && values.startsOn < today) {
        fail('startsOn', 'La fecha de inicio no puede quedar en el pasado.');
      }
      if (!values.endsOn) fail('endsOn', 'Elige la fecha de cierre.');
      else if ((startChanged || endChanged) && values.endsOn <= values.startsOn) {
        fail('endsOn', 'La fecha de cierre debe ser posterior a la de inicio.');
      } else if (endChanged && values.endsOn <= today) {
        fail('endsOn', 'La fecha de cierre debe ser posterior a hoy.');
      }
      if (values.minAge && values.maxAge && Number(values.maxAge) < Number(values.minAge)) {
        fail('maxAge', 'La edad máxima debe ser mayor o igual a la mínima.');
      }
      if (values.fieldsToUpdate.length === 0) {
        fail('fieldsToUpdate', 'Elige al menos un dato.');
      }
      if (values.scope === CampaignScope.LOCALITIES && values.scopeLocalityIds.length === 0) {
        fail('scopeLocalityIds', 'Selecciona al menos una localidad.');
      }
      if (values.scope === CampaignScope.TENANTS && values.scopeTenantIds.length === 0) {
        fail('scopeTenantIds', 'Selecciona al menos una institución.');
      }
    });
}

/** Criterios para la API: lo que está vacío no filtra. */
function toCriteria(values: CampaignFormValues): EligibilityCriteria {
  return {
    grades: values.grades,
    statuses: values.statuses,
    genderCodes: values.genderCodes,
    localityIds: values.localityIds,
    neighborhoodIds: values.neighborhoodIds,
    ...(values.minAge ? { minAge: Number(values.minAge) } : {}),
    ...(values.maxAge ? { maxAge: Number(values.maxAge) } : {}),
    // Desmarcada significa "no filtra", no "solo los que no se gradúan".
    ...(values.readyToGraduate ? { readyToGraduate: true } : {}),
  };
}

function toScope(values: CampaignFormValues) {
  return {
    scope: values.scope,
    scopeLocalityIds: values.scope === CampaignScope.LOCALITIES ? values.scopeLocalityIds : [],
    scopeTenantIds: values.scope === CampaignScope.TENANTS ? values.scopeTenantIds : [],
  };
}

/** Cuerpo del alta; las distritales llevan además el alcance. */
export function toCampaignInput(
  values: CampaignFormValues,
  origin: CampaignOrigin,
  status: CampaignInput['status'],
  now: Date,
): CampaignInput | DistrictCampaignInput {
  const input: CampaignInput = {
    title: values.title,
    description: values.description,
    category: values.category,
    startsAt: startOfCampaign(values.startsOn, now),
    endsAt: endOfBogotaDay(values.endsOn),
    status,
    criteria: toCriteria(values),
    fieldsToUpdate: values.fieldsToUpdate,
    emailMessage: values.emailMessage,
    stages: toStageInputs(values.stages),
  };
  return origin === CampaignOrigin.DISTRICT ? { ...input, ...toScope(values) } : input;
}

const sameValue = (a: unknown, b: unknown) => {
  const normalize = (value: unknown) =>
    JSON.stringify(Array.isArray(value) ? [...value].sort() : value);
  return normalize(a) === normalize(b);
};

const CRITERIA_KEYS = [
  'grades',
  'statuses',
  'genderCodes',
  'localityIds',
  'neighborhoodIds',
  'minAge',
  'maxAge',
  'readyToGraduate',
] as const;
const SCOPE_KEYS = ['scope', 'scopeLocalityIds', 'scopeTenantIds'] as const;

/**
 * Cambios que hay que mandar al editar, solo con lo que cambió.
 *
 * La API responde 409 si el cierre viaja junto con el inicio, los criterios o el
 * alcance. En ese caso salen dos: al alargar va primero el cierre y al acortar va
 * de último, para que el cierre nunca quede antes del inicio entre uno y otro.
 *
 * @param publish `true` para publicar un borrador.
 * @returns Los cambios en el orden en que se mandan; vacío si no cambió nada.
 */
export function buildCampaignPatches(
  campaign: CampaignDetail,
  values: CampaignFormValues,
  publish: boolean,
  now: Date,
): DistrictCampaignPatch[] {
  const before = toCampaignForm(campaign);
  const changed = (key: keyof CampaignFormValues) => !sameValue(before[key], values[key]);
  const main: DistrictCampaignPatch = {};

  if (changed('title')) main.title = values.title;
  if (changed('description')) main.description = values.description;
  if (changed('emailMessage')) main.emailMessage = values.emailMessage;
  if (campaign.isSystemCampaign) return Object.keys(main).length > 0 ? [main] : [];

  if (changed('category')) main.category = values.category;

  if (changed('fieldsToUpdate')) main.fieldsToUpdate = values.fieldsToUpdate;
  if (changed('stages')) main.stages = toStageInputs(values.stages);
  if (publish) main.status = 'ACTIVE';

  let changesLocked = false;
  if (changed('startsOn')) {
    main.startsAt = startOfCampaign(values.startsOn, now);
    changesLocked = true;
  }
  if (CRITERIA_KEYS.some(changed)) {
    main.criteria = toCriteria(values);
    changesLocked = true;
  }
  if (campaign.origin === CampaignOrigin.DISTRICT && SCOPE_KEYS.some(changed)) {
    Object.assign(main, toScope(values));
    changesLocked = true;
  }

  if (!changed('endsOn')) return Object.keys(main).length > 0 ? [main] : [];
  const end = { endsAt: endOfBogotaDay(values.endsOn) };
  if (!changesLocked) return [{ ...main, ...end }];
  return values.endsOn > before.endsOn ? [end, main] : [main, end];
}

/** Campo del formulario al que corresponde un error de la API. */
export function formFieldFromApi(field: string): keyof CampaignFormValues | null {
  const name = field.replace(/^criteria\./, '');
  if (name === 'startsAt') return 'startsOn';
  if (name === 'endsAt') return 'endsOn';
  // Un error dentro de una etapa llega como `stages.1.name`.
  if (name.startsWith('stages.')) return 'stages';
  return name in EMPTY_CAMPAIGN_FORM ? (name as keyof CampaignFormValues) : null;
}
