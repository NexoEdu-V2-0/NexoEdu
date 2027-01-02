import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  CAMPAIGN_FIELDS_TO_UPDATE,
  CampaignCategory,
  CampaignScope,
  CampaignStatus,
  ErrorCode,
  MAX_OPEN_CAMPAIGNS_PER_SCHOOL,
  NOTIFICATION_TITLE_MAX_LENGTH,
  type CampaignDetail,
  type CampaignFieldToUpdate,
  type CampaignInput,
  type CampaignPatch,
  type DistrictCampaignInput,
  type DistrictCampaignPatch,
  type EligibilityCriteria,
} from '@nexoedu/shared';
import { isDeepStrictEqual } from 'node:util';
import { toCampaignDocument } from './campaign-documents.rules';
import { prepareStages, toCampaignStages } from './campaign-stages.rules';

const bogotaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const STUDY_WORK_CAMPAIGN_FIELDS: CampaignFieldToUpdate[] = [
  'studyPlace',
  'studySince',
  'workPlace',
  'workSince',
];

/**
 * Ordena los campos de una campaña. Sin `occupationStatus` no queda ningún lugar
 * ni fecha, porque no habría cómo saber si corresponden al estudiante.
 * @param fields Campos que mandó quien crea o edita la campaña.
 * @returns los campos sin repetidos, en el orden de `CAMPAIGN_FIELDS_TO_UPDATE`.
 */
export function normalizeOccupationFields(
  fields: readonly CampaignFieldToUpdate[],
): CampaignFieldToUpdate[] {
  const next = new Set(fields);
  if (!next.has('occupationStatus')) {
    for (const field of STUDY_WORK_CAMPAIGN_FIELDS) {
      next.delete(field);
    }
  }
  return CAMPAIGN_FIELDS_TO_UPDATE.filter((field) => next.has(field));
}

function criteriaColumns(criteria: EligibilityCriteria = {}) {
  return {
    criteriaGrades: [...(criteria.grades ?? [])].sort(),
    criteriaStatuses: [...(criteria.statuses ?? [])].sort(),
    criteriaGenderCodes: [...(criteria.genderCodes ?? [])].sort(),
    criteriaLocalityIds: [...(criteria.localityIds ?? [])].sort((a, b) => a - b),
    criteriaNeighborhoodIds: [...(criteria.neighborhoodIds ?? [])].sort((a, b) => a - b),
    criteriaMinAge: criteria.minAge ?? null,
    criteriaMaxAge: criteria.maxAge ?? null,
    criteriaReadyToGraduate: criteria.readyToGraduate ?? null,
  };
}

/** Datos de una campaña que se usan para editarla y armar la respuesta. */
export interface CampaignRow extends ReturnType<typeof criteriaColumns> {
  id: string;
  title: string;
  description: string;
  category: CampaignCategory;
  emailMessage: string;
  fieldsToUpdate: string[];
  /** Lista JSON de etapas; se lee y se escribe con `campaign-stages.rules.ts`. */
  stages: unknown;
  /** Objeto JSON del documento; las distritales no tienen la columna. */
  document?: unknown;
  status: CampaignStatus;
  startsAt: Date;
  endsAt: Date | null;
  /** Clave de la imagen en el almacenamiento (nunca la URL, que vence). */
  imageKey: string | null;
}

/** Alcance distrital tal como se guarda, con las listas sin uso vacías. */
export interface DistrictScope {
  scope: CampaignScope;
  scopeLocalityIds: number[];
  scopeTenantIds: string[];
}

/**
 * Pasa las columnas `criteria_*` de una campaña (del colegio o distrital) a los
 * criterios que entiende EligibilityService.
 * @param row Columnas de criterios como vienen de la base.
 * @returns los criterios; un valor nulo queda como `undefined` (no filtra).
 */
export function readCriteria(row: ReturnType<typeof criteriaColumns>): EligibilityCriteria {
  return {
    grades: row.criteriaGrades,
    statuses: row.criteriaStatuses,
    genderCodes: row.criteriaGenderCodes,
    localityIds: row.criteriaLocalityIds,
    neighborhoodIds: row.criteriaNeighborhoodIds,
    minAge: row.criteriaMinAge ?? undefined,
    maxAge: row.criteriaMaxAge ?? undefined,
    readyToGraduate: row.criteriaReadyToGraduate ?? undefined,
  };
}

/** Indica si otro alta o reapertura superaría el máximo de campañas abiertas. */
export function isCampaignLimitReached(openCount: number): boolean {
  return openCount >= MAX_OPEN_CAMPAIGNS_PER_SCHOOL;
}

/** Valida el tope con el conteo obtenido bajo el candado del colegio. */
export function assertCampaignCapacity(openCount: number): void {
  if (isCampaignLimitReached(openCount)) {
    throw new ConflictException({
      code: ErrorCode.CAMPAIGN_LIMIT_REACHED,
      message:
        'La institución ya tiene 20 campañas abiertas (borradores, programadas o activas). Espera a que alguna cierre para crear o reabrir otra.',
    });
  }
}

/** Explica un dato de campaña inválido con el formato común de errores HTTP. */
export function invalidCampaign(field: string, message: string): never {
  throw new BadRequestException({
    code: ErrorCode.VALIDATION_FAILED,
    message: 'Hay datos inválidos en la campaña.',
    details: [{ field, message }],
  });
}

// Puede pasar si solo se mandan lugar o fecha de ocupación sin `occupationStatus`.
function emptyFields(): never {
  invalidCampaign('fieldsToUpdate', 'Para pedir la ocupación incluye occupationStatus.');
}

function assertCriteria(criteria?: EligibilityCriteria): void {
  if (
    criteria?.minAge !== undefined &&
    criteria.maxAge !== undefined &&
    criteria.maxAge < criteria.minAge
  ) {
    invalidCampaign('criteria.maxAge', 'La edad máxima debe ser mayor o igual a la mínima.');
  }
}

function lockedSchedule(row: CampaignRow, endsAt: Date | undefined, now: Date): boolean {
  return (
    row.startsAt <= now || (endsAt !== undefined && endsAt.getTime() !== row.endsAt?.getTime())
  );
}

function alreadyStarted(): never {
  throw new ConflictException({
    code: ErrorCode.CAMPAIGN_ALREADY_STARTED,
    message:
      'El inicio, los criterios y el alcance están bloqueados después de iniciar o al cambiar el cierre.',
  });
}

/** Calcula el cierre por fecha aunque todavía figure como activa o borrador en la base. */
export function campaignStatus(
  row: Pick<CampaignRow, 'endsAt' | 'status'>,
  now: Date,
): CampaignStatus {
  return row.endsAt && row.endsAt < now ? CampaignStatus.CLOSED : row.status;
}

/**
 * Dice si la campaña se puede descartar (HU-107). Se mira el estado guardado y
 * no el calculado: un borrador vencido se ve como cerrado, pero nunca se publicó.
 */
export function canDiscard(row: { status: CampaignStatus; isSystemCampaign?: boolean }): boolean {
  return row.status === CampaignStatus.DRAFT && !row.isSystemCampaign;
}

/**
 * Valida el descarte de un borrador.
 * @throws ConflictException 409 `SYSTEM_CAMPAIGN_LOCKED` en Graduados y
 *   `CAMPAIGN_NOT_DRAFT` si ya se publicó.
 */
export function assertDiscardable(row: {
  status: CampaignStatus;
  isSystemCampaign?: boolean;
}): void {
  if (row.isSystemCampaign) {
    throw new ConflictException({
      code: ErrorCode.SYSTEM_CAMPAIGN_LOCKED,
      message: 'Graduados es una campaña del sistema y no se puede eliminar.',
    });
  }
  if (!canDiscard(row)) {
    throw new ConflictException({
      code: ErrorCode.CAMPAIGN_NOT_DRAFT,
      message: 'Solo se pueden descartar los borradores.',
    });
  }
}

/**
 * Dice si ya se le puede contar a los estudiantes que la campaña existe: está
 * publicada, sin vencer, y empieza hoy o antes (fecha de Bogotá).
 *
 * Se compara el día y no la hora porque el formulario guarda "hoy" con un
 * minuto de margen: con la hora exacta, una campaña de hoy nunca avisaría.
 */
export function isAnnounceable(
  row: Pick<CampaignRow, 'status' | 'startsAt' | 'endsAt'>,
  now: Date,
): boolean {
  return (
    campaignStatus(row, now) === CampaignStatus.ACTIVE &&
    bogotaDate.format(row.startsAt) <= bogotaDate.format(now)
  );
}

/**
 * Título de un aviso de campaña, recortado si no cabe en una notificación.
 * @param prefix Qué pasó, por ejemplo `Nueva campaña: `.
 */
export function campaignNoticeTitle(prefix: string, campaignTitle: string): string {
  const title = `${prefix}${campaignTitle}`;
  if (title.length <= NOTIFICATION_TITLE_MAX_LENGTH) return title;
  return `${title.slice(0, NOTIFICATION_TITLE_MAX_LENGTH - 1).trimEnd()}…`;
}

/** Valida las fechas y devuelve los datos listos para guardar el alta. */
export function newCampaign(input: CampaignInput, actorId: string, now: Date) {
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  if (startsAt < now) invalidCampaign('startsAt', 'El inicio no puede quedar en el pasado.');
  if (endsAt <= startsAt) invalidCampaign('endsAt', 'El cierre debe ser posterior al inicio.');
  assertCriteria(input.criteria);
  const { title, description, emailMessage, status } = input;
  const category = input.category ?? CampaignCategory.DATA_UPDATE;
  const fieldsToUpdate = normalizeOccupationFields(input.fieldsToUpdate);
  if (fieldsToUpdate.length === 0) emptyFields();
  return {
    title,
    description,
    category,
    emailMessage,
    fieldsToUpdate,
    status,
    startsAt,
    endsAt,
    stages: prepareStages(input.stages ?? []),
    createdByUserId: actorId,
    ...criteriaColumns(input.criteria),
  };
}

/** Valida una edición frente al estado actual, incluida la reapertura por fecha de Bogotá. */
export function campaignChanges(row: CampaignRow, input: CampaignPatch, now: Date) {
  const { title, description, category, emailMessage, criteria } = input;
  // Solo se descarta un borrador que nunca se publicó. Si una publicada pudiera
  // volver a borrador, se borraría una campaña con estudiantes inscritos.
  if (input.status === CampaignStatus.DRAFT && row.status !== CampaignStatus.DRAFT) {
    invalidCampaign('status', 'Una campaña publicada no puede volver a borrador.');
  }
  const fieldsToUpdate = input.fieldsToUpdate && normalizeOccupationFields(input.fieldsToUpdate);
  if (fieldsToUpdate?.length === 0) emptyFields();
  const startsAt = input.startsAt === undefined ? undefined : new Date(input.startsAt);
  const endsAt = input.endsAt === undefined ? undefined : new Date(input.endsAt);
  const changesStart = startsAt !== undefined && startsAt.getTime() !== row.startsAt.getTime();
  const changesEnd = endsAt !== undefined && endsAt.getTime() !== row.endsAt?.getTime();
  const changesCriteria =
    criteria !== undefined &&
    !isDeepStrictEqual(criteriaColumns(criteria), criteriaColumns(readCriteria(row)));
  const closed = campaignStatus(row, now) === CampaignStatus.CLOSED;
  if ((changesStart || changesCriteria) && lockedSchedule(row, endsAt, now)) {
    alreadyStarted();
  }
  if (changesEnd && bogotaDate.format(endsAt) <= bogotaDate.format(now)) {
    invalidCampaign('endsAt', 'El nuevo cierre debe ser posterior a hoy en Bogotá.');
  }
  const nextEnd = endsAt ?? row.endsAt;
  if (nextEnd && nextEnd <= (startsAt ?? row.startsAt)) {
    invalidCampaign('endsAt', 'El cierre debe ser posterior al inicio.');
  }
  if (closed && !changesEnd && input.status && input.status !== CampaignStatus.CLOSED) {
    invalidCampaign('endsAt', 'Envía un nuevo cierre para reabrir la campaña.');
  }
  assertCriteria(criteria);
  // Un borrador se puede rehacer entero, aunque su fecha de inicio ya haya pasado.
  const stagesLocked = row.status !== CampaignStatus.DRAFT && row.startsAt <= now;
  return {
    title,
    description,
    category,
    emailMessage,
    fieldsToUpdate,
    startsAt,
    endsAt,
    stages: input.stages && prepareStages(input.stages, row.stages, stagesLocked),
    status: closed && changesEnd ? CampaignStatus.ACTIVE : input.status,
    ...(criteria !== undefined ? criteriaColumns(criteria) : {}),
  };
}

/** Combina y valida el alcance distrital; las listas de otros alcances se vacían. */
export function districtScope(
  input: DistrictCampaignInput | DistrictCampaignPatch,
  before?: DistrictScope & CampaignRow,
  now?: Date,
): DistrictScope {
  const scope = input.scope ?? before?.scope ?? CampaignScope.ALL;
  const localityIds = (input.scopeLocalityIds ?? before?.scopeLocalityIds ?? [])
    .slice()
    .sort((a, b) => a - b);
  const tenantIds = (input.scopeTenantIds ?? before?.scopeTenantIds ?? []).slice().sort();
  const endsAt = input.endsAt === undefined ? undefined : new Date(input.endsAt);
  if (
    before &&
    now &&
    lockedSchedule(before, endsAt, now) &&
    (scope !== before.scope ||
      !isDeepStrictEqual(
        localityIds,
        [...before.scopeLocalityIds].sort((a, b) => a - b),
      ) ||
      !isDeepStrictEqual(tenantIds, [...before.scopeTenantIds].sort()))
  ) {
    alreadyStarted();
  }
  const result = {
    scope,
    scopeLocalityIds: scope === CampaignScope.LOCALITIES ? localityIds : [],
    scopeTenantIds: scope === CampaignScope.TENANTS ? tenantIds : [],
  };
  if (scope === CampaignScope.LOCALITIES && !result.scopeLocalityIds.length) {
    invalidCampaign('scopeLocalityIds', 'Selecciona al menos una localidad.');
  }
  if (scope === CampaignScope.TENANTS && !result.scopeTenantIds.length) {
    invalidCampaign('scopeTenantIds', 'Selecciona al menos una institución.');
  }
  return result;
}

/**
 * Convierte campañas de ambos orígenes en la respuesta HTTP común.
 * La URL firmada de la imagen la arma el servicio (necesita el almacenamiento) y entra ya lista.
 */
export function toCampaignDetail(
  row: CampaignRow & ({ isSystemCampaign: boolean } | (DistrictScope & { endsAt: Date })),
  now: Date,
  imageUrl: string | null = null,
): CampaignDetail {
  const common = {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    canDiscard: canDiscard(row),
    emailMessage: row.emailMessage,
    fieldsToUpdate: CAMPAIGN_FIELDS_TO_UPDATE.filter((field) => row.fieldsToUpdate.includes(field)),
    criteria: readCriteria(row),
    stages: toCampaignStages(row),
    document: toCampaignDocument(row.document),
    startsAt: row.startsAt.toISOString(),
    status: campaignStatus(row, now),
    imageUrl,
  };
  if ('scope' in row) {
    return {
      ...common,
      origin: 'DISTRICT',
      isSystemCampaign: false,
      endsAt: row.endsAt.toISOString(),
      scope: row.scope,
      scopeLocalityIds: row.scopeLocalityIds,
      scopeTenantIds: row.scopeTenantIds,
    };
  }
  return row.endsAt === null
    ? { ...common, origin: 'INSTITUTIONAL', isSystemCampaign: true, endsAt: null }
    : {
        ...common,
        origin: 'INSTITUTIONAL',
        isSystemCampaign: false,
        endsAt: row.endsAt.toISOString(),
      };
}
