import type { CampaignStage } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import {
  stageDateLabel,
  stageMessageSchema,
  stageProgress,
  toStageForms,
  toStageInputs,
} from './stages.rules';
import { buildStages } from './testing';

const labels = (stages: CampaignStage[]) => stages.map((_, index) => stageDateLabel(stages, index));

describe('etapas de una campaña', () => {
  it('dice cuáles pasaron, cuál va y cuáles faltan', () => {
    const stages = buildStages(1);
    expect(stages.map((_, index) => stageProgress(stages, index))).toEqual([
      'DONE',
      'CURRENT',
      'UPCOMING',
    ]);
    expect(labels(stages)).toEqual([
      'Terminó el 16/02/2027',
      'En curso · hasta el 26/02/2027, aprox.',
      'Pendiente',
    ]);
    expect(labels(buildStages(2))[2]).toBe('Desde el 16/02/2027');
  });

  it('va y vuelve del formulario sin mandar la fecha de la primera ni cuándo empezaron', () => {
    const inputs = toStageInputs(toStageForms(buildStages(1)));
    expect(inputs[0]).toEqual({
      name: 'Inscripciones',
      message: '',
      link: null,
      estimatedEndDate: null,
    });
    expect(inputs[1]).toMatchObject({ estimatedEndDate: '2027-02-26' });
    expect(inputs[1]).not.toHaveProperty('startedAt');
  });

  it.each([
    ['', true],
    ['https://ejemplo.co/postulacion', true],
    ['ejemplo.co', false],
    ['javascript:alert(1)', false],
  ])('el enlace "%s" se acepta: %s', (link, valid) => {
    const form = { message: 'Hola', link, estimatedEndDate: '', sendEmail: false };
    expect(stageMessageSchema.safeParse(form).success).toBe(valid);
  });
});
