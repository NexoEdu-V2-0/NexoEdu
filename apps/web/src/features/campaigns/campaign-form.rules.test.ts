import { describe, expect, it } from 'vitest';
import {
  buildCampaignPatches,
  campaignFormSchema,
  EMPTY_CAMPAIGN_FORM,
  formFieldFromApi,
  toCampaignForm,
  toCampaignInput,
  type CampaignFormValues,
} from './campaign-form.rules';
import { DEFAULT_STAGES, EMPTY_STAGE } from './stages.rules';
import { buildCampaign, buildStages } from './testing';

const NOW = new Date('2026-12-21T15:00:00.000Z');
const valid: CampaignFormValues = {
  ...EMPTY_CAMPAIGN_FORM,
  title: 'Actualiza tus datos',
  description: 'Confirma tus datos.',
  startsOn: '2027-01-10',
  endsOn: '2027-01-31',
};
const upcoming = buildCampaign({
  startsAt: '2027-01-10T05:00:00.000Z',
  endsAt: '2027-02-01T04:59:59.000Z',
});

/** Errores por campo, como los verá el formulario. */
function errorsOf(changes: Partial<CampaignFormValues>, campaign?: typeof upcoming) {
  const base = campaign ? toCampaignForm(campaign) : valid;
  const result = campaignFormSchema(campaign, NOW).safeParse({ ...base, ...changes });
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((issue) => [issue.path[0], issue.message]));
}

describe('campaignFormSchema', () => {
  it('acepta un alta correcta, incluso si empieza hoy', () => {
    expect(errorsOf({})).toEqual({});
    expect(errorsOf({ startsOn: '2026-12-21' })).toEqual({});
  });

  it('marca cada dato que falta o no cuadra', () => {
    expect(errorsOf({ title: ' ', description: 'x'.repeat(2001), endsOn: '2027-01-10' })).toEqual({
      title: 'Escribe un título para la campaña.',
      description: 'La descripción no puede pasar de 2.000 caracteres.',
      endsOn: 'La fecha de cierre debe ser posterior a la de inicio.',
    });
    expect(errorsOf({ startsOn: '2026-12-20' })).toHaveProperty('startsOn');
    expect(errorsOf({ minAge: '18', maxAge: '14' })).toHaveProperty('maxAge');
    expect(errorsOf({ minAge: 'abc' })).toHaveProperty('minAge');
    expect(errorsOf({ fieldsToUpdate: [] })).toHaveProperty('fieldsToUpdate');
    expect(errorsOf({ scope: 'TENANTS' })).toHaveProperty('scopeTenantIds');
    expect(errorsOf({ scope: 'LOCALITIES' })).toHaveProperty('scopeLocalityIds');
  });

  it('al editar no reclama por fechas viejas que no se tocaron', () => {
    const closed = buildCampaign({
      startsAt: '2025-01-10T05:00:00.000Z',
      endsAt: '2025-02-01T04:59:59.000Z',
      status: 'CLOSED',
    });
    expect(errorsOf({ title: 'Otro' }, closed)).toEqual({});
    expect(errorsOf({ endsOn: '2025-03-01' }, closed)).toHaveProperty('endsOn');
  });
});

describe('tipo de campaña en el formulario', () => {
  it('viaja al crear y solo se manda al editar si cambió', () => {
    const input = toCampaignInput({ ...valid, category: 'HEALTH' }, 'INSTITUTIONAL', 'DRAFT', NOW);
    expect(input.category).toBe('HEALTH');
    const form = toCampaignForm(upcoming);
    expect(buildCampaignPatches(upcoming, form, false, NOW)).toEqual([]);
    expect(buildCampaignPatches(upcoming, { ...form, category: 'EMPLOYMENT' }, false, NOW)).toEqual(
      [{ category: 'EMPLOYMENT' }],
    );
  });
});

describe('toCampaignInput', () => {
  it('no manda criterios vacíos ni alcance en la institucional', () => {
    const input = toCampaignInput(valid, 'INSTITUTIONAL', 'ACTIVE', NOW);
    expect(input.startsAt).toBe('2027-01-10T05:00:00.000Z');
    expect(input.endsAt).toBe('2027-02-01T04:59:59.000Z');
    expect(input.criteria).not.toHaveProperty('readyToGraduate');
    expect(input.criteria).not.toHaveProperty('minAge');
    expect(input).not.toHaveProperty('scope');
  });

  it('manda los géneros elegidos y los conserva al volver a abrir la campaña', () => {
    const input = toCampaignInput({ ...valid, genderCodes: ['F'] }, 'INSTITUTIONAL', 'ACTIVE', NOW);
    expect(input.criteria?.genderCodes).toEqual(['F']);
    const saved = buildCampaign({ criteria: { genderCodes: ['F'] } });
    expect(toCampaignForm(saved).genderCodes).toEqual(['F']);
  });

  it('si empieza hoy manda un instante que no quedó en el pasado', () => {
    const input = toCampaignInput({ ...valid, startsOn: '2026-12-21' }, 'DISTRICT', 'DRAFT', NOW);
    expect(new Date(input.startsAt).getTime()).toBeGreaterThan(NOW.getTime());
    expect(input).toHaveProperty('scope', 'ALL');
  });
});

describe('buildCampaignPatches', () => {
  const patch = (changes: Partial<CampaignFormValues>, publish = false) =>
    buildCampaignPatches(upcoming, { ...toCampaignForm(upcoming), ...changes }, publish, NOW);

  it('manda solo lo que cambió', () => {
    expect(patch({})).toEqual([]);
    expect(patch({ title: 'Nuevo' })).toEqual([{ title: 'Nuevo' }]);
    expect(patch({}, true)).toEqual([{ status: 'ACTIVE' }]);
  });

  it('separa el cierre de los criterios, porque juntos la API responde 409', () => {
    const longer = patch({ endsOn: '2027-02-15', grades: ['11'] });
    expect(longer).toHaveLength(2);
    expect(longer[0]).toEqual({ endsAt: '2027-02-16T04:59:59.000Z' });
    expect(longer[1]).toHaveProperty('criteria.grades', ['11']);

    const shorter = patch({ endsOn: '2027-01-09', startsOn: '2027-01-02' });
    expect(shorter[0]).toHaveProperty('startsAt');
    expect(shorter[1]).toHaveProperty('endsAt');
  });

  it('en Graduados solo manda los textos', () => {
    const system = buildCampaign({ isSystemCampaign: true, endsAt: null });
    const values = { ...toCampaignForm(system), title: 'Graduados 2026', grades: ['11'] };
    expect(buildCampaignPatches(system, values, false, NOW)).toEqual([{ title: 'Graduados 2026' }]);
  });
});

describe('formFieldFromApi', () => {
  it('traduce los nombres de la API a los del formulario', () => {
    expect(formFieldFromApi('endsAt')).toBe('endsOn');
    expect(formFieldFromApi('criteria.maxAge')).toBe('maxAge');
    expect(formFieldFromApi('otro')).toBeNull();
  });
});

describe('etapas en el formulario', () => {
  it('pide el nombre de la etapa y las manda completas', () => {
    const [first, last] = DEFAULT_STAGES;
    expect(errorsOf({ stages: [first!, EMPTY_STAGE, last!] })).toHaveProperty('stages');
    const values = { ...valid, stages: [first!, { ...EMPTY_STAGE, name: 'Revisión' }, last!] };
    const input = toCampaignInput(values, 'INSTITUTIONAL', 'ACTIVE', NOW);
    expect(input.stages?.map((stage) => stage.name)).toEqual([
      'Inscripciones',
      'Revisión',
      'Cierre',
    ]);
  });

  it('al editar solo van si cambiaron', () => {
    const campaign = buildCampaign({ stages: buildStages(0) });
    const values = toCampaignForm(campaign);
    expect(buildCampaignPatches(campaign, values, false, NOW)).toEqual([]);
    expect(buildCampaignPatches(campaign, { ...values, stages: [] }, false, NOW)).toEqual([
      { stages: [] },
    ]);
    expect(formFieldFromApi('stages.1.name')).toBe('stages');
  });
});
