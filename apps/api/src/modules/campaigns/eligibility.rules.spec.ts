import { StudentStatus, type EligibilityCriteria } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import {
  ageOn,
  bogotaToday,
  isEligible,
  toStudentFilter,
  type EligibilityStudent,
  type StudentCriteriaFilter,
} from './eligibility.rules';

const today = '2026-12-17';

/** Estudiante base: 17 años cumplidos el 10 de mayo, grado 11, por graduarse. */
const student: EligibilityStudent = {
  birthDate: new Date('2009-05-10'),
  gradeCode: '11',
  status: StudentStatus.ACTIVE,
  genderCode: 'F',
  localityId: 3,
  neighborhoodId: 12,
  readyToGraduate: true,
};

/** Aplica el filtro de la base en memoria, para compararlo con `isEligible`. */
function matchesFilter(s: EligibilityStudent, filter: StudentCriteriaFilter): boolean {
  return (
    (!filter.gradeCodes || filter.gradeCodes.includes(s.gradeCode)) &&
    filter.statuses.includes(s.status) &&
    (!filter.genderCodes || filter.genderCodes.includes(s.genderCode)) &&
    (!filter.localityIds || filter.localityIds.includes(s.localityId)) &&
    (!filter.neighborhoodIds || filter.neighborhoodIds.includes(s.neighborhoodId)) &&
    (filter.readyToGraduate === undefined || filter.readyToGraduate === s.readyToGraduate) &&
    (!filter.bornOnOrBefore || s.birthDate <= filter.bornOnOrBefore) &&
    (!filter.bornAfter || s.birthDate > filter.bornAfter)
  );
}

describe('bogotaToday', () => {
  it('a las 11 p. m. en Bogotá sigue siendo el mismo día aunque en UTC ya sea mañana', () => {
    expect(bogotaToday(new Date('2026-12-18T04:00:00Z'))).toBe('2026-12-17');
  });
});

describe('ageOn', () => {
  it.each([
    ['2009-12-17', 17, 'cumple hoy'],
    ['2009-12-18', 16, 'cumple mañana'],
    ['2009-12-16', 17, 'cumplió ayer'],
  ])('nacido el %s tiene %i (%s)', (birth, age) => {
    expect(ageOn(new Date(birth), today)).toBe(age);
  });

  it('quien nació un 29 de febrero cumple el 1 de marzo en años no bisiestos', () => {
    const leapling = new Date('2008-02-29');
    expect(ageOn(leapling, '2026-02-28')).toBe(17);
    expect(ageOn(leapling, '2026-03-01')).toBe(18);
  });
});

describe('isEligible', () => {
  it('sin criterios entra cualquiera, y las listas vacías tampoco filtran', () => {
    expect(isEligible(student, {}, today)).toBe(true);
    const empty = { grades: [], statuses: [], localityIds: [], neighborhoodIds: [] };
    expect(isEligible(student, empty, today)).toBe(true);
  });

  // Una fila por criterio: con qué valor entra y con cuál queda por fuera.
  const cases: [string, EligibilityCriteria, EligibilityCriteria][] = [
    ['grado', { grades: ['10', '11'] }, { grades: ['9'] }],
    ['estado', { statuses: [StudentStatus.ACTIVE] }, { statuses: [StudentStatus.ALUMNI] }],
    ['género', { genderCodes: ['F', 'O'] }, { genderCodes: ['M'] }],
    ['localidad', { localityIds: [3] }, { localityIds: [1, 2] }],
    ['barrio', { neighborhoodIds: [12, 40] }, { neighborhoodIds: [13] }],
    ['edad mínima', { minAge: 17 }, { minAge: 18 }],
    ['edad máxima', { maxAge: 17 }, { maxAge: 16 }],
    ['por graduarse', { readyToGraduate: true }, { readyToGraduate: false }],
  ];

  it.each(cases)('%s: cumple con un valor y no con otro', (_name, yes, no) => {
    expect(isEligible(student, yes, today)).toBe(true);
    expect(isEligible(student, no, today)).toBe(false);
  });

  it('tiene que cumplir todos los criterios a la vez', () => {
    const criteria = { grades: ['11'], statuses: [StudentStatus.ACTIVE], minAge: 18 };
    expect(isEligible(student, criteria, today)).toBe(false);
  });

  it('un inactivo nunca cumple, ni siquiera si la campaña pide ese estado', () => {
    const inactive = { ...student, status: StudentStatus.INACTIVE };
    for (const criteria of [{}, { statuses: [StudentStatus.INACTIVE] }]) {
      expect(isEligible(inactive, criteria, today)).toBe(false);
      expect(matchesFilter(inactive, toStudentFilter(criteria, today))).toBe(false);
    }
  });

  it('un egresado sí cuenta cuando no se filtra por estado', () => {
    expect(isEligible({ ...student, status: StudentStatus.ALUMNI }, {}, today)).toBe(true);
  });

  it('Graduados: grado 11, activo y por graduarse', () => {
    const graduates = {
      grades: ['11'],
      statuses: [StudentStatus.ACTIVE],
      readyToGraduate: true,
    };
    expect(isEligible(student, graduates, today)).toBe(true);
    expect(isEligible({ ...student, readyToGraduate: false }, graduates, today)).toBe(false);
    expect(isEligible({ ...student, status: StudentStatus.ALUMNI }, graduates, today)).toBe(false);
  });
});

describe('toStudentFilter', () => {
  it('deja por fuera lo que no filtra', () => {
    expect(toStudentFilter({ grades: [], minAge: undefined }, today)).toEqual({
      gradeCodes: undefined,
      statuses: ['ACTIVE', 'ALUMNI'],
      localityIds: undefined,
      neighborhoodIds: undefined,
      readyToGraduate: undefined,
      bornOnOrBefore: undefined,
      bornAfter: undefined,
    });
  });

  it('convierte la edad en un rango de fechas de nacimiento', () => {
    const filter = toStudentFilter({ minAge: 14, maxAge: 17 }, today);
    expect(filter.bornOnOrBefore).toEqual(new Date('2012-12-17'));
    expect(filter.bornAfter).toEqual(new Date('2008-12-17'));
  });

  it('un 29 de febrero usa el 28 en años no bisiestos', () => {
    const filter = toStudentFilter({ minAge: 18 }, '2028-02-29');
    expect(filter.bornOnOrBefore).toEqual(new Date('2010-02-28'));
  });

  // Recorre cumpleaños alrededor de cada borde y revisa que el filtro de la
  // base y la función pura digan lo mismo.
  const births = [
    '2008-12-16',
    '2008-12-17',
    '2008-12-18',
    '2009-12-17',
    '2012-12-16',
    '2012-12-17',
    '2012-12-18',
    '2010-02-28',
    '2010-03-01',
  ];
  const ageCriteria: EligibilityCriteria[] = [
    { minAge: 14 },
    { maxAge: 17 },
    { minAge: 14, maxAge: 17 },
  ];

  it.each(births)('nacido el %s: el filtro coincide con isEligible', (birth) => {
    const s = { ...student, birthDate: new Date(birth) };
    for (const criteria of ageCriteria) {
      for (const day of [today, '2028-02-29', '2027-03-01']) {
        expect(matchesFilter(s, toStudentFilter(criteria, day))).toBe(isEligible(s, criteria, day));
      }
    }
  });

  it('las listas también coinciden con isEligible', () => {
    const criteria = {
      grades: ['11'],
      genderCodes: ['F'],
      localityIds: [3],
      neighborhoodIds: [12],
      readyToGraduate: true,
    };
    expect(matchesFilter(student, toStudentFilter(criteria, today))).toBe(true);
    const other = { ...student, neighborhoodId: 99 };
    expect(matchesFilter(other, toStudentFilter(criteria, today))).toBe(false);
    expect(isEligible(other, criteria, today)).toBe(false);
  });
});
