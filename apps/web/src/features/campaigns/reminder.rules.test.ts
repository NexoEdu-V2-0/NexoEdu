import { describe, expect, it } from 'vitest';
import { reminderAudience, reminderSentLabel, tooSoonLabel } from './reminder.rules';

describe('recordatorio de Graduados', () => {
  it('dice a cuántos les llega', () => {
    expect(reminderAudience({ missing: 17, enrolled: 4 })).toContain(
      'a los 17 estudiantes de grado 11 que todavía no actualizan sus datos (13 sin inscribirse y 4 inscritos)',
    );
    expect(reminderAudience({ missing: 1, enrolled: 1 })).toContain(
      'al estudiante de grado 11 que todavía no actualiza sus datos (0 sin inscribirse y 1 inscrito)',
    );
  });

  it('avisa de los que no tienen la cuenta activa', () => {
    const base = { notified: 15, emailsQueued: 15, skippedPendingActivation: 0 };
    expect(reminderSentLabel(base)).toBe('Recordatorio enviado a 15 estudiantes.');
    expect(reminderSentLabel({ ...base, skippedPendingActivation: 2 })).toContain(
      '2 no tienen la cuenta activa',
    );
  });

  it('dice la hora del próximo en Bogotá, y no se rompe si falta el dato', () => {
    expect(tooSoonLabel({ nextAllowedAt: '2026-12-22T20:30:00.000Z' })).toContain('3:30');
    expect(tooSoonLabel(undefined)).toBe('Espera 24 horas antes de volver a enviarlo.');
  });
});
