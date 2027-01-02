import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  currentStageIndex,
  ErrorCode,
  FIRST_CAMPAIGN_STAGE,
  LAST_CAMPAIGN_STAGE,
  MAX_CAMPAIGN_STAGES,
  MIN_CAMPAIGN_STAGES,
  type AdvanceCampaignStageRequest,
  type CampaignStage,
  type CampaignStageInput,
} from '@nexoedu/shared';
import { bogotaToday } from './eligibility.rules';

/**
 * Etapa como se guarda en la columna `stages`. Es un `type` y no una interfaz
 * porque Prisma solo acepta así un objeto dentro de una columna JSON.
 */
export type StoredStage = {
  name: string;
  message: string;
  link: string | null;
  estimatedEndDate: string | null;
  /** En la primera siempre es `null`: empieza con la campaña. */
  startedAt: string | null;
};

/** Lo que se necesita de una campaña para saber en qué etapa va. */
export interface StagedCampaign {
  stages: unknown;
  startsAt: Date;
  endsAt: Date | null;
}

function invalidStages(message: string): never {
  throw new BadRequestException({
    code: ErrorCode.VALIDATION_FAILED,
    message: 'Hay datos inválidos en la campaña.',
    details: [{ field: 'stages', message }],
  });
}

function stageConflict(message: string): never {
  throw new ConflictException({ code: ErrorCode.CAMPAIGN_STAGE_CONFLICT, message });
}

/** La columna solo la escribe este archivo, así que basta con decirle a TypeScript qué trae. */
function storedStages(stages: unknown): StoredStage[] {
  return stages as StoredStage[];
}

/** Posición de la etapa en curso; la primera cuenta como empezada aunque no tenga fecha. */
function currentIndex(stages: StoredStage[]): number {
  return Math.max(currentStageIndex(stages), 0);
}

/**
 * Valida las etapas que llegan y las deja listas para guardar. Conserva la fecha
 * de las que ya empezaron.
 * @param input Todas las etapas, en orden. Vacío = la campaña no usa etapas.
 * @param before Etapas guardadas; vacío al crear.
 * @param locked `true` si la campaña ya se publicó y empezó: lo que los inscritos
 *   ya vieron no se puede quitar ni renombrar.
 * @throws BadRequestException 400 `VALIDATION_FAILED` si la lista no cumple las reglas.
 */
export function prepareStages(
  input: CampaignStageInput[],
  before: unknown = [],
  locked = false,
): StoredStage[] {
  const previous = storedStages(before);
  if (input.length === 0) {
    if (locked && previous.length > 0) {
      invalidStages('La campaña ya empezó y no se le pueden quitar las etapas.');
    }
    return [];
  }
  if (input.length < MIN_CAMPAIGN_STAGES || input.length > MAX_CAMPAIGN_STAGES) {
    invalidStages(`Usa entre ${MIN_CAMPAIGN_STAGES} y ${MAX_CAMPAIGN_STAGES} etapas.`);
  }
  if (input[0]!.name !== FIRST_CAMPAIGN_STAGE || input.at(-1)!.name !== LAST_CAMPAIGN_STAGE) {
    invalidStages(
      `La primera etapa es "${FIRST_CAMPAIGN_STAGE}" y la última es "${LAST_CAMPAIGN_STAGE}".`,
    );
  }
  const started =
    locked && previous.length > 0 ? previous.slice(0, currentIndex(previous) + 1) : [];
  if (started.some((stage, index) => input[index]?.name !== stage.name)) {
    invalidStages('No se pueden quitar ni renombrar las etapas que ya empezaron.');
  }
  // Si el cierre ya empezó, agregar otra etapa dejaría la campaña abierta otra vez.
  if (started.length > 0 && started.length === previous.length && input.length > previous.length) {
    invalidStages('La campaña ya está en su última etapa.');
  }
  return input.map((stage, index) => ({
    name: stage.name,
    message: stage.message ?? '',
    link: stage.link ?? null,
    // El fin de la primera etapa es el cierre de las inscripciones; no se guarda dos veces.
    estimatedEndDate: index === 0 ? null : (stage.estimatedEndDate ?? null),
    startedAt: started[index]?.startedAt ?? null,
  }));
}

/**
 * Pasa a la etapa siguiente.
 * @param row Campaña con sus etapas guardadas.
 * @param published `true` si la campaña ya se publicó (aunque haya cerrado).
 * @returns todas las etapas, con la nueva ya empezada.
 * @throws ConflictException 409 `CAMPAIGN_STAGE_CONFLICT` si no se puede avanzar.
 */
export function advanceStage(
  row: StagedCampaign,
  published: boolean,
  input: AdvanceCampaignStageRequest,
  now: Date,
): StoredStage[] {
  const stages = storedStages(row.stages);
  if (stages.length === 0) stageConflict('Esta campaña no usa etapas.');
  if (!published || row.startsAt > now) stageConflict('La campaña todavía no ha empezado.');
  const current = currentIndex(stages);
  if (current === stages.length - 1) stageConflict('La campaña ya está en su última etapa.');
  // Dos clics seguidos, o dos personas a la vez: solo avanza el primero.
  if (input.fromStage !== current) {
    stageConflict('La campaña ya cambió de etapa. Actualiza la página para verla.');
  }
  return stages.map((stage, index) =>
    index === current + 1
      ? {
          name: stage.name,
          message: input.message,
          link: input.link ?? null,
          estimatedEndDate: input.estimatedEndDate ?? null,
          startedAt: now.toISOString(),
        }
      : stage,
  );
}

/**
 * Etapas como las ve la web. La primera toma sus fechas de la campaña.
 * @param row Campaña con sus etapas guardadas.
 */
export function toCampaignStages(row: StagedCampaign): CampaignStage[] {
  return storedStages(row.stages).map((stage, index) =>
    index === 0
      ? {
          ...stage,
          startedAt: row.startsAt.toISOString(),
          estimatedEndDate: row.endsAt ? bogotaToday(row.endsAt) : null,
        }
      : stage,
  );
}
