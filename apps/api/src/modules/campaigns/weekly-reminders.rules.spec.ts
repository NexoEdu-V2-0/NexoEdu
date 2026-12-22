import { describe, expect, it } from 'vitest';
import { pickReminders, type PendingCampaign } from './weekly-reminders.rules';

const ana = { userId: 'ana', email: 'ana@example.test' };
const luis = { userId: 'luis', email: 'luis@example.test' };

function campaign(
  title: string,
  endsAt: string | null,
  recipients: PendingCampaign['recipients'],
): PendingCampaign {
  return {
    ref: { origin: 'INSTITUTIONAL', id: title },
    title,
    schoolName: 'Colegio',
    endsAt: endsAt ? new Date(endsAt) : null,
    isSystemCampaign: endsAt === null,
    recipients,
  };
}

describe('pickReminders', () => {
  it('manda un solo correo aunque deba varias campañas y esté en rojo', () => {
    const reminders = pickReminders(
      [campaign('Tarde', '2027-02-01', [ana]), campaign('Pronto', '2027-01-15', [ana])],
      [ana],
      new Set(),
    );
    expect(reminders).toHaveLength(1);
    expect(reminders[0]?.campaign?.title).toBe('Pronto');
  });

  it('nombra Graduados antes que las demás', () => {
    const [reminder] = pickReminders(
      [campaign('Pronto', '2027-01-15', [ana]), campaign('Graduados', null, [ana])],
      [],
      new Set(),
    );
    expect(reminder?.campaign?.title).toBe('Graduados');
  });

  it('avisa sin campaña a quien solo está en rojo', () => {
    expect(pickReminders([], [luis], new Set())).toEqual([{ ...luis, campaign: null }]);
  });

  it('no escribe a los excluidos', () => {
    const reminders = pickReminders(
      [campaign('Pronto', '2027-01-15', [ana])],
      [luis],
      new Set(['ana', 'luis']),
    );
    expect(reminders).toEqual([]);
  });
});
