import { describe, expect, it } from 'vitest';
import { personInitials, schoolInitials } from './initials';

describe('schoolInitials', () => {
  it('toma la inicial de las dos últimas palabras', () => {
    expect(schoolInitials('Colegio Distrital Los Andes')).toBe('LA');
    expect(schoolInitials('IED Rebolo')).toBe('IR');
  });

  it('con una sola palabra devuelve una letra y con espacios sobrantes los ignora', () => {
    expect(schoolInitials('  Carrizal ')).toBe('C');
    expect(schoolInitials('   ')).toBe('');
  });
});

describe('personInitials', () => {
  it('une la inicial del primer nombre y la del primer apellido', () => {
    expect(personInitials('Daniela', 'Ariza Molina')).toBe('DA');
    expect(personInitials('Andrés Felipe', 'De la Hoz Rincón')).toBe('AD');
  });

  it('pone la inicial en mayúscula aunque el dato venga en minúscula', () => {
    expect(personInitials('ángela', 'ruiz')).toBe('ÁR');
  });
});
