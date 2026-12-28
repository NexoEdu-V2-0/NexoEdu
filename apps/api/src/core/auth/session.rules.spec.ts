import { describe, expect, it } from 'vitest';
import { isWithdrawnMembership, toDisplayName } from './session.rules';

describe('toDisplayName', () => {
  it('toma el primer nombre y el primer apellido', () => {
    expect(toDisplayName('Valentina Sofía', 'Rojas Pérez')).toBe('Valentina Rojas');
  });

  it('ignora los espacios de más', () => {
    expect(toDisplayName('  Ana   María ', ' Gómez  Ruiz')).toBe('Ana Gómez');
  });

  it('no corta un apellido compuesto en la partícula', () => {
    expect(toDisplayName('Ana María', 'De la Hoz Pérez')).toBe('Ana De la Hoz');
    expect(toDisplayName('Luis', 'del Río')).toBe('Luis del Río');
  });

  it('con un solo apellido o nombre usa lo que haya', () => {
    expect(toDisplayName('Luis', '')).toBe('Luis');
    expect(toDisplayName('', 'Gómez')).toBe('Gómez');
  });

  it('sin nombres devuelve null', () => {
    expect(toDisplayName(' ', '')).toBeNull();
  });
});

describe('isWithdrawnMembership', () => {
  const closed = { role: 'STUDENT', status: 'DISABLED', endReason: 'TRANSFER' };

  it.each(['TRANSFER', 'WITHDRAWN'])('reconoce al estudiante retirado por %s', (endReason) => {
    expect(isWithdrawnMembership({ ...closed, endReason })).toBe(true);
  });

  it.each([
    ['nunca tuvo colegio', null],
    ['ya lo matriculó otro colegio', { ...closed, status: 'ACTIVE', endReason: null }],
    ['lo desactivaron', { ...closed, endReason: 'DEACTIVATED' }],
    ['es un admin', { ...closed, role: 'INSTITUTION_ADMIN' }],
  ])('no lo es si %s', (_case, latest) => {
    expect(isWithdrawnMembership(latest)).toBe(false);
  });
});
