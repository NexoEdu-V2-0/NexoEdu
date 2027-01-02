import type { AdvanceCampaignStageRequest, CampaignStageInput } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import { advanceStage, prepareStages, toCampaignStages } from './campaign-stages.rules';

const now = new Date('2027-02-16T15:00:00Z');
const names = (...middle: string[]): CampaignStageInput[] =>
  ['Inscripciones', ...middle, 'Cierre'].map((name) => ({ name }));
const campaign = (stages: unknown) => ({
  stages,
  startsAt: new Date('2027-02-01T05:00:00Z'),
  // 11:59 p. m. del 15 en Bogotá ya es 16 en UTC.
  endsAt: new Date('2027-02-16T04:59:59Z'),
});
const advance: AdvanceCampaignStageRequest = {
  fromStage: 0,
  message: 'Estamos revisando la lista.',
  sendEmail: false,
};

describe('prepareStages', () => {
  it('acepta una lista vacía y completa los datos opcionales', () => {
    expect(prepareStages([])).toEqual([]);
    expect(prepareStages(names('Revisión'))[1]).toEqual({
      name: 'Revisión',
      message: '',
      link: null,
      estimatedEndDate: null,
      startedAt: null,
    });
  });

  it.each([
    ['una sola etapa', [{ name: 'Inscripciones' }]],
    ['más de seis', names('a', 'b', 'c', 'd', 'e')],
    ['otra primera etapa', [{ name: 'Inicio' }, { name: 'Cierre' }]],
    ['otra última etapa', [{ name: 'Inscripciones' }, { name: 'Fin' }]],
  ])('rechaza %s', (_case, input) => {
    expect(() => prepareStages(input)).toThrow();
  });

  it('protege las etapas que ya empezaron y conserva su fecha', () => {
    const before = advanceStage(
      campaign(prepareStages(names('Revisión', 'Feria'))),
      true,
      advance,
      now,
    );
    expect(() => prepareStages([], before, true)).toThrow();
    expect(() => prepareStages(names('Otra', 'Feria'), before, true)).toThrow();
    expect(() => prepareStages(names(), before, true)).toThrow();

    const edited = prepareStages(names('Revisión', 'Entrevista'), before, true);
    expect(edited.map((stage) => stage.name)).toEqual([
      'Inscripciones',
      'Revisión',
      'Entrevista',
      'Cierre',
    ]);
    expect(edited[1]?.startedAt).toBe(now.toISOString());
  });

  it('un borrador se puede rehacer entero', () => {
    expect(prepareStages([], prepareStages(names('Revisión')))).toEqual([]);
  });
});

describe('advanceStage', () => {
  const row = campaign(prepareStages(names('Revisión')));

  it('empieza la siguiente con su mensaje y deja igual las demás', () => {
    const stages = advanceStage(row, true, { ...advance, estimatedEndDate: '2027-02-26' }, now);
    expect(stages[1]).toEqual({
      name: 'Revisión',
      message: 'Estamos revisando la lista.',
      link: null,
      estimatedEndDate: '2027-02-26',
      startedAt: now.toISOString(),
    });
    expect(stages[2]?.startedAt).toBeNull();
  });

  it('no avanza dos veces con el mismo clic ni pasa de la última', () => {
    const second = campaign(advanceStage(row, true, advance, now));
    expect(() => advanceStage(second, true, advance, now)).toThrow('ya cambió de etapa');
    const last = campaign(advanceStage(second, true, { ...advance, fromStage: 1 }, now));
    expect(() => advanceStage(last, true, { ...advance, fromStage: 2 }, now)).toThrow('última');
  });

  it('no avanza sin etapas, en borrador ni antes del inicio', () => {
    expect(() => advanceStage(campaign([]), true, advance, now)).toThrow('no usa etapas');
    expect(() => advanceStage(row, false, advance, now)).toThrow('no ha empezado');
    expect(() => advanceStage(row, true, advance, new Date('2027-01-31T00:00:00Z'))).toThrow(
      'no ha empezado',
    );
  });
});

describe('toCampaignStages', () => {
  it('la primera etapa toma sus fechas de la campaña, en la fecha de Bogotá', () => {
    const [first, second] = toCampaignStages(campaign(prepareStages(names())));
    expect(first).toMatchObject({
      startedAt: '2027-02-01T05:00:00.000Z',
      estimatedEndDate: '2027-02-15',
    });
    expect(second?.startedAt).toBeNull();
  });
});
