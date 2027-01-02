import {
  CAMPAIGN_STAGE_LINK_MAX_LENGTH,
  CAMPAIGN_STAGE_MESSAGE_MAX_LENGTH,
  CAMPAIGN_STAGE_NAME_MAX_LENGTH,
  currentStageIndex,
  FIRST_CAMPAIGN_STAGE,
  LAST_CAMPAIGN_STAGE,
  type CampaignStage,
  type CampaignStageInput,
} from '@nexoedu/shared';
import { z } from 'zod';
import { formatDate } from '@/features/students/students.rules';

/** Una etapa en el formulario de la campaña. Lo que va vacío es texto vacío. */
export interface StageFormValue {
  name: string;
  message: string;
  link: string;
  /** `YYYY-MM-DD`. */
  estimatedEndDate: string;
}

/** Etapa vacía, para "Agregar etapa". */
export const EMPTY_STAGE: StageFormValue = {
  name: '',
  message: '',
  link: '',
  estimatedEndDate: '',
};

/** Con las que empieza una campaña que usa etapas: solo las dos fijas. */
export const DEFAULT_STAGES: StageFormValue[] = [
  { ...EMPTY_STAGE, name: FIRST_CAMPAIGN_STAGE },
  { ...EMPTY_STAGE, name: LAST_CAMPAIGN_STAGE },
];

const message = z
  .string()
  .trim()
  .max(
    CAMPAIGN_STAGE_MESSAGE_MAX_LENGTH,
    `El mensaje no puede pasar de ${CAMPAIGN_STAGE_MESSAGE_MAX_LENGTH} caracteres.`,
  );

/** Validación de una etapa en el formulario de la campaña. */
export const stageFormSchema: z.ZodType<StageFormValue, StageFormValue> = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Escribe el nombre de la etapa.')
    .max(
      CAMPAIGN_STAGE_NAME_MAX_LENGTH,
      `El nombre no puede pasar de ${CAMPAIGN_STAGE_NAME_MAX_LENGTH} caracteres.`,
    ),
  message,
  link: z.string(),
  estimatedEndDate: z.string(),
});

/** Lo que se escribe al pasar de etapa o al corregir la actual. */
export interface StageMessageForm {
  message: string;
  link: string;
  estimatedEndDate: string;
  sendEmail: boolean;
}

/** Validación del diálogo de una etapa. Solo deja enlaces web, igual que la API. */
export const stageMessageSchema: z.ZodType<StageMessageForm, StageMessageForm> = z.object({
  message: message.min(1, 'Escribe el mensaje para los inscritos.'),
  link: z
    .string()
    .trim()
    .max(
      CAMPAIGN_STAGE_LINK_MAX_LENGTH,
      `El enlace no puede pasar de ${CAMPAIGN_STAGE_LINK_MAX_LENGTH} caracteres.`,
    )
    .refine(
      (value) => value === '' || /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(value),
      'El enlace debe empezar por https:// y ser válido.',
    ),
  estimatedEndDate: z.string(),
  sendEmail: z.boolean(),
});

/** Pasa las etapas guardadas a los valores del formulario. */
export function toStageForms(stages: CampaignStage[]): StageFormValue[] {
  return stages.map(({ name, message, link, estimatedEndDate }, index) => ({
    name,
    message,
    link: link ?? '',
    // La fecha de la primera es el cierre de la campaña, que ya tiene su propio campo.
    estimatedEndDate: index === 0 ? '' : (estimatedEndDate ?? ''),
  }));
}

/** Pasa las etapas del formulario a lo que recibe la API. */
export function toStageInputs(stages: StageFormValue[]): CampaignStageInput[] {
  return stages.map(({ name, message, link, estimatedEndDate }) => ({
    name,
    message,
    link: link || null,
    estimatedEndDate: estimatedEndDate || null,
  }));
}

/** Cómo va una etapa frente a la que está en curso. */
export type StageProgress = 'DONE' | 'CURRENT' | 'UPCOMING';

/** Dice si una etapa ya pasó, está en curso o falta. */
export function stageProgress(stages: CampaignStage[], index: number): StageProgress {
  const current = currentStageIndex(stages);
  if (index === current) return 'CURRENT';
  return index < current ? 'DONE' : 'UPCOMING';
}

/** Línea de fecha de una etapa ("Terminó el 15/02/2027", "En curso · hasta el…"). */
export function stageDateLabel(stages: CampaignStage[], index: number): string {
  const { estimatedEndDate } = stages[index]!;
  const progress = stageProgress(stages, index);
  if (progress === 'DONE') {
    // Una etapa termina cuando empieza la siguiente, no en su fecha estimada.
    const nextStart = stages[index + 1]?.startedAt;
    return nextStart ? `Terminó el ${formatDate(nextStart)}` : 'Terminada';
  }
  const until = estimatedEndDate ? `hasta el ${formatDate(estimatedEndDate)}, aprox.` : '';
  if (progress === 'UPCOMING') return until ? `Pendiente · ${until}` : 'Pendiente';
  if (index === stages.length - 1) return `Desde el ${formatDate(stages[index]!.startedAt!)}`;
  return until ? `En curso · ${until}` : 'En curso';
}
